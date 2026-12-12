/**
 * Pure dispatch logic: no DOM, no I/O. Shared by the browser and the optional sync worker,
 * so both always compute identical results for the same action.
 */
export type Status = "pending" | "printed" | "dispatched" | "cancelled";
export type Unit = "bag" | "brass" | "ton" | "piece";

export const MATERIALS = {
  cement_opc53: { unit: "bag" },
  cement_ppc: { unit: "bag" },
  sand_river: { unit: "brass" },
  sand_crush: { unit: "brass" },
  metal_20: { unit: "brass" },
  steel_tmt12: { unit: "ton" },
  steel_tmt8: { unit: "ton" },
  bricks_red: { unit: "piece" },
} as const satisfies Record<string, { unit: Unit }>;

export type MaterialKey = keyof typeof MATERIALS;
export const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];

export interface Order {
  id: string;
  no: number;
  party: string;
  vehicle: string;
  material: MaterialKey;
  qty: number;
  status: Status;
  approvedAt: number;
  printedAt?: number;
  printCount: number;
  dispatchedAt?: number;
  cancelledAt?: number;
  /** Last time anything on this order changed; used to flash fresh changes. */
  updatedAt: number;
}

export interface DemoState {
  /** Monotonic change counter. */
  rev: number;
  /** Last issued order number. */
  seq: number;
  orders: Order[];
}

export type Action =
  | { type: "approve"; id: string; at: number; party: string; vehicle: string; material: MaterialKey; qty: number }
  | { type: "print"; id: string; at: number }
  | { type: "dispatch"; id: string; at: number }
  | { type: "undo"; id: string; at: number }
  | { type: "cancel"; id: string; at: number }
  | { type: "reset"; at: number };

const MAX_ORDERS = 100;
const MAX_QTY = 100_000;
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;

export function unitOf(material: MaterialKey): Unit {
  return MATERIALS[material].unit;
}

/** "mh13ab4521" / "MH 13 AB 4521" -> "MH-13-AB-4521". Returns null when it is not a plausible plate. */
export function normalizeVehicle(raw: string): string | null {
  const flat = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/.exec(flat);
  if (!m) return null;
  return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]}-${m[4]}`;
}

export function parseQty(raw: string): number | null {
  const n = Number(raw.trim().replace(",", "."));
  if (!Number.isFinite(n) || n <= 0 || n > MAX_QTY) return null;
  return Math.round(n * 100) / 100;
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function ago(now: number, minutes: number): number {
  return Math.max(now - minutes * 60_000, startOfDay(now) + 60_000);
}

/** Three realistic orders so the demo looks alive the moment it opens. */
export function initialState(now: number): DemoState {
  const base = { printCount: 0 };
  return {
    rev: 1,
    seq: 104,
    orders: [
      {
        ...base,
        id: "seed-0104",
        no: 104,
        party: "Patil Builders",
        vehicle: "MH-13-AB-4521",
        material: "cement_opc53",
        qty: 50,
        status: "pending",
        approvedAt: ago(now, 4),
        updatedAt: ago(now, 4),
      },
      {
        ...base,
        id: "seed-0103",
        no: 103,
        party: "Jadhav Constructions",
        vehicle: "MH-13-CX-2290",
        material: "sand_river",
        qty: 2,
        status: "dispatched",
        approvedAt: ago(now, 62),
        printedAt: ago(now, 55),
        printCount: 1,
        dispatchedAt: ago(now, 48),
        updatedAt: ago(now, 48),
      },
      {
        ...base,
        id: "seed-0102",
        no: 102,
        party: "Kale Infra",
        vehicle: "MH-12-KP-7731",
        material: "steel_tmt12",
        qty: 1.5,
        status: "dispatched",
        approvedAt: ago(now, 118),
        printedAt: ago(now, 110),
        printCount: 1,
        dispatchedAt: ago(now, 101),
        updatedAt: ago(now, 101),
      },
    ],
  };
}

function patch(state: DemoState, id: string, change: (o: Order) => Order | null): DemoState {
  let touched = false;
  const orders = state.orders.map((o) => {
    if (o.id !== id) return o;
    const next = change(o);
    if (!next) return o;
    touched = true;
    return next;
  });
  return touched ? { ...state, rev: state.rev + 1, orders } : state;
}

/** Applies one action. Invalid or out-of-order actions return the same state object (a no-op). */
export function reduce(state: DemoState, action: Action): DemoState {
  const at = Number.isFinite(action.at) ? action.at : Date.now();
  switch (action.type) {
    case "approve": {
      const party = String(action.party ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
      const vehicle = normalizeVehicle(String(action.vehicle ?? ""));
      const qty = typeof action.qty === "number" ? parseQty(String(action.qty)) : null;
      if (!party || !vehicle || qty === null) return state;
      if (!(action.material in MATERIALS)) return state;
      if (!ID_RE.test(String(action.id)) || state.orders.some((o) => o.id === action.id)) return state;
      const no = state.seq + 1;
      const order: Order = {
        id: action.id,
        no,
        party,
        vehicle,
        material: action.material,
        qty,
        status: "pending",
        approvedAt: at,
        printCount: 0,
        updatedAt: at,
      };
      const orders = [order, ...state.orders].sort((a, b) => b.no - a.no).slice(0, MAX_ORDERS);
      return { rev: state.rev + 1, seq: no, orders };
    }
    case "print":
      return patch(state, action.id, (o) =>
        o.status === "pending" || o.status === "printed"
          ? { ...o, status: "printed", printedAt: o.printedAt ?? at, printCount: o.printCount + 1, updatedAt: at }
          : null,
      );
    case "dispatch":
      // Material can only leave after its slip was printed: no slip, no release.
      return patch(state, action.id, (o) =>
        o.status === "printed" ? { ...o, status: "dispatched", dispatchedAt: at, updatedAt: at } : null,
      );
    case "undo":
      return patch(state, action.id, (o) => {
        if (o.status !== "dispatched") return null;
        const { dispatchedAt: _gone, ...rest } = o;
        return { ...rest, status: "printed", updatedAt: at };
      });
    case "cancel":
      return patch(state, action.id, (o) =>
        o.status === "pending" || o.status === "printed"
          ? { ...o, status: "cancelled", cancelledAt: at, updatedAt: at }
          : null,
      );
    case "reset": {
      const fresh = initialState(at);
      return { ...fresh, rev: state.rev + 1 };
    }
    default:
      return state;
  }
}

export function isDemoState(v: unknown): v is DemoState {
  if (!v || typeof v !== "object") return false;
  const s = v as DemoState;
  return (
    typeof s.rev === "number" &&
    typeof s.seq === "number" &&
    Array.isArray(s.orders) &&
    s.orders.every(
      (o) =>
        o &&
        typeof o.id === "string" &&
        typeof o.no === "number" &&
        typeof o.qty === "number" &&
        o.material in MATERIALS &&
        typeof o.status === "string",
    )
  );
}

export function isToday(ts: number, now: number): boolean {
  return ts >= startOfDay(now) && ts < startOfDay(now) + 86_400_000;
}

export function todaysOrders(state: DemoState, now: number): Order[] {
  return state.orders.filter((o) => isToday(o.approvedAt, now)).sort((a, b) => b.no - a.no);
}

export interface Summary {
  approved: number;
  pending: number;
  dispatched: number;
}

export function summarize(orders: Order[]): Summary {
  let approved = 0;
  let pending = 0;
  let dispatched = 0;
  for (const o of orders) {
    if (o.status === "cancelled") continue;
    approved++;
    if (o.status === "dispatched") dispatched++;
    else pending++;
  }
  return { approved, pending, dispatched };
}
