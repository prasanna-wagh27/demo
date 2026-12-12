/**
 * Ledgers and sales numbers, derived from orders + payments. Nothing here is stored: the same
 * state always gives the same books, so every connected screen agrees to the paisa.
 */
import { DAY_MS, daysAgo, startOfDay } from "./dates";
import { itemTotal, orderTotal } from "./money";
import { partyKey } from "./party";
import type { DemoState, MaterialKey, Order, Party, PayMode, Payment } from "./store";
import { PAY_MODES } from "./store";

export type PayState = "paid" | "partial" | "unpaid";

export interface OrderBook {
  total: number;
  paid: number;
  due: number;
  state: PayState;
  /** Modes used for payments taken against this very order (counter payments). */
  modes: PayMode[];
}

export interface PartyBook {
  party: Party;
  /** Cancelled orders are not billed. */
  orders: Order[];
  payments: Payment[];
  billed: number;
  received: number;
  /** Opening balance + billed - received. Negative means the party paid in advance. */
  outstanding: number;
  /** How much of the opening balance is still unpaid. */
  openingDue: number;
  lastPaymentAt: number | undefined;
  /** Approval time of the oldest order that still has a balance (or undefined). */
  oldestDueAt: number | undefined;
  overLimit: boolean;
}

export interface Books {
  parties: PartyBook[];
  byOrder: Map<string, OrderBook>;
  byParty: Map<string, PartyBook>;
  outstanding: number;
  partiesWithDues: number;
}

/**
 * Receipts first settle the order they were taken for. What is left (receipts "on account") clears the
 * opening balance, then the oldest unpaid order, and so on. Any surplus is the party's advance.
 */
export function buildBooks(state: DemoState): Books {
  const byOrder = new Map<string, OrderBook>();
  const byParty = new Map<string, PartyBook>();
  const parties: PartyBook[] = [];

  for (const party of state.parties) {
    const orders = state.orders
      .filter((o) => o.status !== "cancelled" && partyKey(o.party) === party.key)
      .sort((a, b) => a.approvedAt - b.approvedAt || a.no - b.no);
    const payments = state.payments.filter((p) => p.party === party.key).sort((a, b) => b.at - a.at);
    const totals = new Map(orders.map((o) => [o.id, orderTotal(o)]));

    const direct = new Map<string, number>();
    const modes = new Map<string, Set<PayMode>>();
    let pool = 0;
    let received = 0;
    for (const p of payments) {
      received += p.amount;
      if (p.orderId && totals.has(p.orderId)) {
        direct.set(p.orderId, (direct.get(p.orderId) ?? 0) + p.amount);
        const set = modes.get(p.orderId) ?? new Set<PayMode>();
        set.add(p.mode);
        modes.set(p.orderId, set);
      } else pool += p.amount;
    }
    // A counter payment can exceed its bill (rate changed, over-collected): the excess is on account.
    const direct2 = new Map<string, number>();
    for (const o of orders) {
      const total = totals.get(o.id) ?? 0;
      const d = direct.get(o.id) ?? 0;
      direct2.set(o.id, Math.min(d, total));
      pool += Math.max(0, d - total);
    }

    const openingDue = Math.max(0, party.opening - pool);
    pool = Math.max(0, pool - party.opening);

    let billed = 0;
    let oldestDueAt: number | undefined;
    for (const o of orders) {
      const total = totals.get(o.id) ?? 0;
      billed += total;
      const have = direct2.get(o.id) ?? 0;
      const take = Math.min(total - have, pool);
      pool -= take;
      const paid = have + take;
      const due = total - paid;
      if (due > 0 && oldestDueAt === undefined) oldestDueAt = o.approvedAt;
      byOrder.set(o.id, {
        total,
        paid,
        due,
        state: due === 0 ? "paid" : paid === 0 ? "unpaid" : "partial",
        modes: [...(modes.get(o.id) ?? [])],
      });
    }
    const outstanding = party.opening + billed - received;
    const book: PartyBook = {
      party,
      orders,
      payments,
      billed,
      received,
      outstanding,
      openingDue,
      lastPaymentAt: payments[0]?.at,
      oldestDueAt,
      overLimit: party.limit > 0 && outstanding > party.limit,
    };
    parties.push(book);
    byParty.set(party.key, book);
  }

  parties.sort((a, b) => b.outstanding - a.outstanding || a.party.name.localeCompare(b.party.name));
  let outstanding = 0;
  let partiesWithDues = 0;
  for (const b of parties) {
    if (b.outstanding > 0) {
      outstanding += b.outstanding;
      partiesWithDues++;
    }
  }
  return { parties, byOrder, byParty, outstanding, partiesWithDues };
}

export type LedgerRow =
  | { kind: "opening"; at: number; debit: number; credit: 0; balance: number }
  | { kind: "order"; at: number; debit: number; credit: 0; balance: number; order: Order; book: OrderBook }
  | { kind: "payment"; at: number; debit: 0; credit: number; balance: number; payment: Payment };

/** Statement for one party, oldest first, with a running balance (what they owe after each line). */
export function ledgerRows(book: PartyBook, books: Books): LedgerRow[] {
  type Event = LedgerRow extends infer R ? (R extends LedgerRow ? Omit<R, "balance"> : never) : never;
  const events: Event[] = [];
  for (const o of book.orders) {
    const ob = books.byOrder.get(o.id);
    if (ob) events.push({ kind: "order", at: o.approvedAt, debit: ob.total, credit: 0, order: o, book: ob });
  }
  for (const p of book.payments) events.push({ kind: "payment", at: p.at, debit: 0, credit: p.amount, payment: p });
  events.sort((a, b) => a.at - b.at);
  const rows: LedgerRow[] = [];
  let balance = 0;
  if (book.party.opening > 0) {
    balance = book.party.opening;
    rows.push({ kind: "opening", at: (events[0]?.at ?? 0) - 1, debit: balance, credit: 0, balance });
  }
  for (const e of events) {
    balance += e.debit - e.credit;
    rows.push({ ...e, balance } as LedgerRow);
  }
  return rows;
}

// ---- dashboard ---------------------------------------------------------------------------------

export interface DayStat {
  start: number;
  orders: number;
  sales: number;
  /** Part of that day's sales already collected (by the party ledgers, as of now). */
  collected: number;
  /** Part of that day's sales still to be collected. */
  due: number;
  /** Cash that actually came in that day, whichever bill it was for. */
  received: number;
}

export interface Stats {
  days: DayStat[];
  sales: number;
  orders: number;
  collected: number;
  due: number;
  received: number;
  byMode: Record<PayMode, number>;
  byMaterial: { material: MaterialKey; amount: number }[];
}

/** Sales are counted when the office approves an order; cancelled orders never count. */
export function salesStats(state: DemoState, books: Books, now: number, days: number): Stats {
  const first = daysAgo(now, days - 1);
  const stats: DayStat[] = Array.from({ length: days }, (_, i) => ({
    start: daysAgo(now, days - 1 - i),
    orders: 0,
    sales: 0,
    collected: 0,
    due: 0,
    received: 0,
  }));
  const at = (ts: number) => (ts < first ? -1 : Math.round((startOfDay(ts) - first) / DAY_MS));
  const material = new Map<MaterialKey, number>();
  const byMode = Object.fromEntries(PAY_MODES.map((m) => [m, 0])) as Record<PayMode, number>;
  for (const o of state.orders) {
    const day = o.status === "cancelled" ? -1 : at(o.approvedAt);
    const d = stats[day];
    const ob = books.byOrder.get(o.id);
    if (!d || !ob) continue;
    d.orders++;
    d.sales += ob.total;
    d.collected += ob.paid;
    d.due += ob.due;
    for (const it of o.items) material.set(it.material, (material.get(it.material) ?? 0) + itemTotal(it));
  }
  for (const p of state.payments) {
    const d = stats[at(p.at)];
    if (!d) continue;
    d.received += p.amount;
    byMode[p.mode] += p.amount;
  }
  const sum = (f: (d: DayStat) => number) => stats.reduce((n, d) => n + f(d), 0);
  return {
    days: stats,
    sales: sum((d) => d.sales),
    orders: sum((d) => d.orders),
    collected: sum((d) => d.collected),
    due: sum((d) => d.due),
    received: sum((d) => d.received),
    byMode,
    byMaterial: [...material].map(([m, amount]) => ({ material: m, amount })).sort((a, b) => b.amount - a.amount),
  };
}
