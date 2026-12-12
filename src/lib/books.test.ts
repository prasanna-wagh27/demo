import { describe, expect, it } from "vitest";
import { buildBooks, ledgerRows, salesStats } from "./books";
import { daysAgo } from "./dates";
import { defaultRate, fmtCompact, fmtMoney, orderTotal, parseMoney } from "./money";
import { type Action, type DemoState, initialState, normalizeState, reduce, todaysOrders } from "./store";

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime();
const base = (): DemoState => ({ rev: 1, seq: 0, orders: [], parties: [], payments: [] });
const approve = (id: string, over: Partial<Extract<Action, { type: "approve" }>> = {}): Action => ({
  type: "approve",
  id,
  at: NOW,
  party: "Patil Builders",
  vehicle: "",
  items: [{ material: "cement_opc53", qty: 100 }], // 100 bags x ₹410 = ₹41,000
  ...over,
});
const run = (s: DemoState, ...actions: Action[]) => actions.reduce(reduce, s);

describe("money", () => {
  it("parses rupees into integer paise and rejects junk", () => {
    expect(parseMoney("410")).toBe(41_000);
    expect(parseMoney("₹ 1,250.50")).toBe(125_050);
    for (const bad of ["", "0", "-5", "1.234", "abc", "1e3"]) expect(parseMoney(bad), bad).toBeNull();
  });
  it("formats Indian grouping and compact axis labels", () => {
    expect(fmtMoney(12_345_600)).toBe("₹1,23,456");
    expect(fmtMoney(125_050)).toBe("₹1,250.50");
    expect(fmtCompact(250_000_00)).toBe("₹2.5L");
    expect(fmtCompact(95_000)).toBe("₹950");
    expect(fmtCompact(0)).toBe("₹0");
  });
  it("prices steel per kg and per ton from one list", () => {
    expect(defaultRate("steel_tmt12", "kg")).toBe(6_600);
    expect(defaultRate("steel_tmt12", "ton")).toBe(6_600_000);
  });
});

describe("orders carry a rate and a total", () => {
  it("uses the price list unless a rate is given, and rejects a bad rate by falling back", () => {
    const s = run(base(), approve("order-000001", { items: [{ material: "cement_opc53", qty: 10, rate: 40_000 }, { material: "sand_river", qty: 2, rate: -5 }] }));
    expect(s.orders[0]!.items.map((i) => i.rate)).toEqual([40_000, 520_000]);
    expect(orderTotal(s.orders[0]!)).toBe(400_000 + 1_040_000);
  });
  it("sums line totals exactly (no float drift): 1.5 ton at ₹66,000", () => {
    expect(orderTotal({ items: [{ material: "steel_tmt12", qty: 1.5, unit: "ton", rate: 6_600_000 }] })).toBe(9_900_000);
  });
  it("creates the party ledger on first order and keeps its saved spelling afterwards", () => {
    const s = run(base(), approve("order-000001"), approve("order-000002", { party: "  patil   BUILDERS " }));
    expect(s.parties.map((p) => p.name)).toEqual(["Patil Builders"]);
    expect(s.orders.every((o) => o.party === "Patil Builders")).toBe(true);
  });
});

describe("payments at the counter", () => {
  it("a credit sale posts no payment; a UPI part payment posts exactly one", () => {
    const credit = run(base(), approve("order-000001"));
    expect(credit.payments).toHaveLength(0);
    const part = run(base(), approve("order-000001", { pay: { mode: "upi", amount: 1_000_000 } }));
    expect(part.payments).toEqual([expect.objectContaining({ mode: "upi", amount: 1_000_000, orderId: "order-000001" })]);
    const book = buildBooks(part);
    expect(book.byOrder.get("order-000001")).toMatchObject({ total: 4_100_000, paid: 1_000_000, due: 3_100_000, state: "partial", modes: ["upi"] });
  });
  it("rejects a payment above the bill, a zero or fractional amount, or an unknown mode", () => {
    const s0 = base();
    for (const pay of [{ mode: "upi", amount: 4_100_001 }, { mode: "cash", amount: 0 }, { mode: "cash", amount: 10.5 }, { mode: "barter", amount: 100 }]) {
      expect(run(s0, approve("order-000001", { pay: pay as never })), JSON.stringify(pay)).toBe(s0);
    }
  });
  it("a fully paid order is 'paid' with nothing due", () => {
    const s = run(base(), approve("order-000001", { pay: { mode: "cash", amount: 4_100_000 } }));
    expect(buildBooks(s).byOrder.get("order-000001")).toMatchObject({ due: 0, state: "paid" });
  });
});

describe("party ledger", () => {
  const two = () => run(base(), approve("order-000001", { at: NOW - 2 * 86_400_000 }), approve("order-000002", { at: NOW - 86_400_000 })); // 2 x ₹41,000, both on credit
  it("outstanding = opening + billed - received", () => {
    let s = run(two(), { type: "party", at: NOW, name: "Patil Builders", phone: "", opening: 500_000, limit: 0 });
    s = reduce(s, { type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 1_000_000, mode: "bank" });
    const b = buildBooks(s).byParty.get("patil builders")!;
    expect([b.billed, b.received, b.outstanding]).toEqual([8_200_000, 1_000_000, 500_000 + 8_200_000 - 1_000_000]);
  });
  it("on-account money clears the opening balance first, then the oldest bill", () => {
    let s = run(two(), { type: "party", at: NOW, name: "Patil Builders", phone: "", opening: 500_000, limit: 0 });
    s = reduce(s, { type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 1_500_000, mode: "upi" });
    const books = buildBooks(s);
    expect(books.byParty.get("patil builders")!.openingDue).toBe(0);
    expect(books.byOrder.get("order-000001")).toMatchObject({ paid: 1_000_000, due: 3_100_000, state: "partial" });
    expect(books.byOrder.get("order-000002")).toMatchObject({ paid: 0, state: "unpaid" });
  });
  it("a receipt against one bill settles that bill, not the oldest", () => {
    const s = reduce(two(), { type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 4_100_000, mode: "cash", orderId: "order-000002" });
    const books = buildBooks(s);
    expect(books.byOrder.get("order-000002")!.state).toBe("paid");
    expect(books.byOrder.get("order-000001")!.state).toBe("unpaid");
  });
  it("overpaying leaves an advance (negative outstanding) and never negative due on a bill", () => {
    const s = reduce(two(), { type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 9_000_000, mode: "bank" });
    const books = buildBooks(s);
    expect(books.byParty.get("patil builders")!.outstanding).toBe(-800_000);
    expect([...books.byOrder.values()].every((o) => o.due === 0 && o.state === "paid")).toBe(true);
    expect(books.outstanding).toBe(0); // advances do not reduce what other parties owe
  });
  it("cancelling an order removes it from the bill; its counter payment becomes money on account", () => {
    let s = run(base(), approve("order-000001", { pay: { mode: "upi", amount: 1_000_000 } }));
    s = reduce(s, { type: "cancel", id: "order-000001", at: NOW });
    const b = buildBooks(s).byParty.get("patil builders")!;
    expect([b.billed, b.received, b.outstanding]).toEqual([0, 1_000_000, -1_000_000]);
  });
  it("flags a party over its credit limit", () => {
    const s = run(two(), { type: "party", at: NOW, name: "Patil Builders", phone: "", opening: 0, limit: 8_000_000 });
    expect(buildBooks(s).byParty.get("patil builders")!.overLimit).toBe(true);
    const s2 = reduce(s, { type: "party", at: NOW, name: "Patil Builders", phone: "", opening: 0, limit: 8_200_000 });
    expect(buildBooks(s2).byParty.get("patil builders")!.overLimit).toBe(false);
  });
  it("statement rows carry a running balance that ends at the outstanding amount", () => {
    let s = run(two(), { type: "party", at: NOW, name: "Patil Builders", phone: "", opening: 500_000, limit: 0 });
    s = reduce(s, { type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 1_000_000, mode: "upi" });
    const books = buildBooks(s);
    const b = books.byParty.get("patil builders")!;
    const rows = ledgerRows(b, books);
    expect(rows.map((r) => r.kind)).toEqual(["opening", "order", "order", "payment"]);
    expect(rows.at(-1)!.balance).toBe(b.outstanding);
  });
});

describe("payment and party actions", () => {
  const withOrder = () => run(base(), approve("order-000001"));
  it("rejects unknown parties, bad modes, duplicate ids and orders of another party", () => {
    const s = withOrder();
    const rcv = (over: object): Action => ({ type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 100, mode: "upi", ...over }) as Action;
    expect(reduce(s, rcv({ party: "Nobody" }))).toBe(s);
    expect(reduce(s, rcv({ mode: "gold" }))).toBe(s);
    expect(reduce(s, rcv({ amount: 0 }))).toBe(s);
    expect(reduce(s, rcv({ orderId: "order-zzzzzz" }))).toBe(s);
    const once = reduce(s, rcv({}));
    expect(reduce(once, rcv({}))).toBe(once);
  });
  it("unpay removes only that payment and restores the balance", () => {
    let s = reduce(withOrder(), { type: "receive", id: "pay-aaaaaa", at: NOW, party: "Patil Builders", amount: 100_000, mode: "cash" });
    s = reduce(s, { type: "unpay", id: "pay-aaaaaa", at: NOW });
    expect(s.payments).toHaveLength(0);
    expect(buildBooks(s).outstanding).toBe(4_100_000);
  });
  it("party upsert edits phone, opening and limit but not the name, and cleans the phone", () => {
    const s = reduce(withOrder(), { type: "party", at: NOW, name: "PATIL builders", phone: "98900 <b>12345", opening: 100, limit: 0 });
    expect(s.parties).toEqual([{ key: "patil builders", name: "Patil Builders", phone: "98900 12345", opening: 100, limit: 0 }]);
    expect(reduce(s, { type: "party", at: NOW, name: "", phone: "", opening: 0, limit: 0 })).toBe(s);
    expect(reduce(s, { type: "party", at: NOW, name: "X", phone: "", opening: -5, limit: 0 })).toBe(s);
  });
});

describe("sales stats", () => {
  const s = initialState(NOW);
  const books = buildBooks(s);
  it("counts every approved, non-cancelled order once, by day", () => {
    const stats = salesStats(s, books, NOW, 30);
    const expected = s.orders.filter((o) => o.approvedAt >= daysAgo(NOW, 29)).length;
    expect(stats.orders).toBe(expected);
    expect(stats.days).toHaveLength(30);
    expect(stats.days.at(-1)!.orders).toBe(todaysOrders(s, NOW).length);
  });
  it("sales = collected + due for every day and in total, and equals the sum of order totals", () => {
    const stats = salesStats(s, books, NOW, 30);
    for (const d of stats.days) expect(d.collected + d.due).toBe(d.sales);
    const total = s.orders.filter((o) => o.approvedAt >= daysAgo(NOW, 29)).reduce((n, o) => n + orderTotal(o), 0);
    expect(stats.sales).toBe(total);
    expect(stats.byMaterial.reduce((n, m) => n + m.amount, 0)).toBe(total);
  });
  it("cash received by mode adds up to the cash received per day", () => {
    const stats = salesStats(s, books, NOW, 30);
    expect(Object.values(stats.byMode).reduce((a, b) => a + b, 0)).toBe(stats.received);
  });
  it("a cancelled order drops out of sales", () => {
    const before = salesStats(s, books, NOW, 7).sales;
    const s2 = reduce(s, { type: "cancel", id: "seed-0104", at: NOW });
    const after = salesStats(s2, buildBooks(s2), NOW, 7).sales;
    expect(before - after).toBe(orderTotal(s.orders.find((o) => o.id === "seed-0104")!));
  });
  it("seed ledgers are internally consistent: outstanding = opening + billed - received for every party", () => {
    for (const b of books.parties) expect(b.outstanding).toBe(b.party.opening + b.billed - b.received);
    expect(books.parties.length).toBeGreaterThanOrEqual(5);
  });
});

describe("normalizeState", () => {
  it("round-trips parties and payments and drops tampered ones", () => {
    const s = initialState(NOW);
    const back = normalizeState(JSON.parse(JSON.stringify(s)))!;
    expect(back.payments).toHaveLength(s.payments.length);
    expect(back.parties).toHaveLength(s.parties.length);
    const bad = JSON.parse(JSON.stringify(s));
    bad.payments[0].amount = -1;
    bad.payments[1].mode = "bitcoin";
    bad.payments[2].party = "ghost";
    expect(normalizeState(bad)!.payments).toHaveLength(s.payments.length - 3);
  });
  it("upgrades a save with no parties or payments: every order's party gets a ledger", () => {
    const old = { rev: 3, seq: 5, orders: [{ id: "old-aaaaaa", no: 5, party: "Old Co", vehicle: "", items: [{ material: "cement_opc53", qty: 10, unit: "bag" }], status: "pending", approvedAt: NOW, updatedAt: NOW, printCount: 0 }] };
    const s = normalizeState(old)!;
    expect(s.parties.map((p) => p.name)).toEqual(["Old Co"]);
    expect(s.payments).toEqual([]);
    expect(s.orders[0]!.items[0]!.rate).toBe(41_000);
  });
  it("reset gives back the sample books on every device identically", () => {
    expect(JSON.stringify(initialState(NOW))).toBe(JSON.stringify(initialState(NOW)));
  });
});
