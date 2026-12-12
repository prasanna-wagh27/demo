/**
 * Sample data so the dashboard and ledgers look alive the moment the demo opens:
 * the three orders of "today" plus 30 days of dispatched history with a realistic mix of
 * paid, part-paid and credit sales. Deterministic: the browser and the sync worker build the same data.
 */
import { DAY_MS, daysAgo, startOfDay } from "./dates";
import { defaultRate, orderTotal } from "./money";
import { partyKey } from "./party";
import { samplePhoto } from "./photo";
import type { DemoState, Item, MaterialKey, Order, Party, PayMode, Payment, Unit } from "./store";

const mk = (name: string, phone: string, opening: number, limit: number): Party => ({
  key: partyKey(name),
  name,
  phone,
  opening: opening * 100,
  limit: limit * 100,
});

/** Rupee amounts here; converted to paise by `mk`. */
export const SEED_PARTIES: Party[] = [
  mk("Patil Builders", "98900 12345", 0, 300_000),
  mk("Jadhav Constructions", "98220 98220", 0, 200_000),
  mk("Kale Infra", "97630 11223", 0, 150_000),
  mk("Deshmukh Developers", "94223 34455", 15_000, 100_000),
  mk("Shinde & Sons", "98813 55667", 12_500, 100_000),
  mk("Gaikwad Constructions", "99700 44556", 0, 75_000),
  mk("Pawar Hardware", "98500 66778", 0, 0),
];

/** Small deterministic PRNG (mulberry32) so history never changes between reloads or devices. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LINES: { material: MaterialKey; unit: Unit; min: number; max: number; step: number }[] = [
  { material: "cement_opc53", unit: "bag", min: 20, max: 120, step: 10 },
  { material: "cement_ppc", unit: "bag", min: 20, max: 100, step: 10 },
  { material: "sand_river", unit: "brass", min: 1, max: 4, step: 0.5 },
  { material: "sand_crush", unit: "brass", min: 1, max: 4, step: 0.5 },
  { material: "metal_20", unit: "brass", min: 1, max: 5, step: 0.5 },
  { material: "steel_tmt12", unit: "kg", min: 200, max: 1500, step: 100 },
  { material: "steel_tmt8", unit: "kg", min: 200, max: 1200, step: 100 },
  { material: "bricks_red", unit: "piece", min: 500, max: 4000, step: 250 },
];
const PLATES = ["MH-13-AB-4521", "MH-13-CX-2290", "MH-12-KP-7731", "MH-14-GH-8812", "MH-13-DE-6074", "MH-42-BT-3105"];
const MODES: PayMode[] = ["upi", "upi", "upi", "cash", "cash", "cheque", "bank"];
export const LAST_SEED_NO = 101;

/** 30 days of dispatched orders (slip numbers 1..101) and the payments that went with them. */
function history(now: number): { orders: Order[]; payments: Payment[] } {
  const rand = rng(20260101);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T;
  const raw: Omit<Order, "no">[] = [];
  const payments: Payment[] = [];
  const settle: { party: string; after: number; amount: number }[] = [];

  for (let d = 30; d >= 1; d--) {
    const day = daysAgo(now, d);
    const weekday = new Date(day).getDay();
    const count = weekday === 0 ? Math.floor(rand() * 2) : 1 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const party = pick(SEED_PARTIES);
      const lines = new Set<(typeof LINES)[number]>();
      const want = 1 + Math.floor(rand() * 3);
      while (lines.size < want) lines.add(pick(LINES));
      const items: Item[] = [...lines].map((l) => {
        const steps = Math.floor((l.max - l.min) / l.step);
        const qty = l.min + Math.floor(rand() * (steps + 1)) * l.step;
        return { material: l.material, qty, unit: l.unit, rate: defaultRate(l.material, l.unit) };
      });
      const approvedAt = day + 8 * 3_600_000 + Math.floor(rand() * 9 * 60) * 60_000;
      const id = `h-${String(raw.length + 1).padStart(4, "0")}`;
      raw.push({
        id,
        party: party.name,
        vehicle: pick(PLATES),
        items,
        status: "dispatched",
        approvedAt,
        printedAt: approvedAt + 6 * 60_000,
        printCount: 1,
        dispatchedAt: approvedAt + 14 * 60_000,
        updatedAt: approvedAt + 14 * 60_000,
      });
    }
  }

  // Keep the newest 101 so numbering ends at #101, right before the three samples of today.
  const kept = raw.slice(-LAST_SEED_NO);
  const orders: Order[] = kept.map((o, i) => ({ ...o, no: LAST_SEED_NO - kept.length + 1 + i }));
  for (const o of orders) {
    const total = orderTotal(o);
    const roll = rand();
    const mode = pick(MODES);
    if (roll < 0.45) {
      payments.push({ id: `pay-${o.id}`, party: partyKey(o.party), amount: total, mode, at: o.approvedAt, orderId: o.id });
    } else if (roll < 0.65) {
      const part = Math.max(100, Math.round((total * (0.3 + rand() * 0.4)) / 10_000) * 10_000);
      payments.push({ id: `pay-${o.id}`, party: partyKey(o.party), amount: Math.min(part, total - 100), mode, at: o.approvedAt, orderId: o.id });
      settle.push({ party: o.party, after: o.approvedAt, amount: total - Math.min(part, total - 100) });
    } else {
      settle.push({ party: o.party, after: o.approvedAt, amount: total });
    }
  }
  // About half of the credit gets collected later as an on-account receipt (older dues first).
  const yesterdayEnd = startOfDay(now) - 1;
  settle.forEach((s, i) => {
    if (rand() < 0.55 && s.after < daysAgo(now, 4)) {
      const at = Math.min(s.after + (3 + Math.floor(rand() * 6)) * DAY_MS + 11 * 3_600_000, yesterdayEnd);
      payments.push({
        id: `rcv-${String(i + 1).padStart(4, "0")}`,
        party: partyKey(s.party),
        amount: Math.round(s.amount / 100) * 100,
        mode: pick(["upi", "bank", "cheque", "cash"] as const),
        at,
        ref: "",
      });
    }
  });
  return { orders: orders.sort((a, b) => b.no - a.no), payments };
}

const ago = (now: number, minutes: number) => Math.max(now - minutes * 60_000, startOfDay(now) + 60_000);

export function seedState(now: number): DemoState {
  const past = history(now);
  const today: Order[] = [
    {
      id: "seed-0104",
      no: 104,
      party: "Patil Builders",
      vehicle: "MH-13-AB-4521",
      items: [
        { material: "cement_opc53", qty: 50, unit: "bag", rate: defaultRate("cement_opc53", "bag") },
        { material: "sand_river", qty: 2, unit: "brass", rate: defaultRate("sand_river", "brass") },
        { material: "steel_tmt12", qty: 500, unit: "kg", rate: defaultRate("steel_tmt12", "kg") },
      ],
      status: "pending",
      approvedAt: ago(now, 4),
      printCount: 0,
      updatedAt: ago(now, 4),
    },
    {
      id: "seed-0103",
      no: 103,
      party: "Jadhav Constructions",
      vehicle: "MH-13-CX-2290",
      items: [{ material: "sand_river", qty: 2, unit: "brass", rate: defaultRate("sand_river", "brass") }],
      status: "dispatched",
      approvedAt: ago(now, 62),
      printedAt: ago(now, 55),
      printCount: 1,
      dispatchedAt: ago(now, 48),
      photo: samplePhoto("MH-13-CX-2290", "#d8b56a"),
      updatedAt: ago(now, 48),
    },
    {
      id: "seed-0102",
      no: 102,
      party: "Kale Infra",
      vehicle: "MH-12-KP-7731",
      items: [{ material: "steel_tmt12", qty: 1.5, unit: "ton", rate: defaultRate("steel_tmt12", "ton") }],
      status: "dispatched",
      approvedAt: ago(now, 118),
      printedAt: ago(now, 110),
      printCount: 1,
      dispatchedAt: ago(now, 101),
      photo: samplePhoto("MH-12-KP-7731", "#7d8791"),
      updatedAt: ago(now, 101),
    },
  ];
  // #104 part-paid on UPI, #103 paid in cash, #102 on credit.
  const payments: Payment[] = [
    ...past.payments,
    { id: "pay-seed-0104", party: partyKey("Patil Builders"), amount: 20_000_00, mode: "upi", at: ago(now, 4), orderId: "seed-0104" },
    { id: "pay-seed-0103", party: partyKey("Jadhav Constructions"), amount: 10_400_00, mode: "cash", at: ago(now, 62), orderId: "seed-0103" },
  ];
  return { rev: 1, seq: 104, orders: [...today, ...past.orders], parties: SEED_PARTIES, payments };
}
