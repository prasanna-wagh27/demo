/**
 * Pure dispatch logic: no DOM, no I/O. Shared by the browser and the optional sync worker,
 * so both always compute identical results for the same action.
 */
import { MAX_PHOTO_CHARS, samplePhoto } from "./photo";

export type Status = "pending" | "printed" | "dispatched" | "cancelled";
export type Unit = "bag" | "brass" | "ton" | "kg" | "piece";

/** `unit` is the auto-matched default; `units` lists what the office may switch to (steel: Kg or Ton). */
export const MATERIALS = {
  cement_opc53: { unit: "bag", units: ["bag"] },
  cement_ppc: { unit: "bag", units: ["bag"] },
  sand_river: { unit: "brass", units: ["brass"] },
  sand_crush: { unit: "brass", units: ["brass"] },
  metal_20: { unit: "brass", units: ["brass"] },
  steel_tmt12: { unit: "kg", units: ["kg", "ton"] },
  steel_tmt8: { unit: "kg", units: ["kg", "ton"] },
  bricks_red: { unit: "piece", units: ["piece"] },
} as const satisfies Record<string, { unit: Unit; units: readonly Unit[] }>;

export type MaterialKey = keyof typeof MATERIALS;
export const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];

/** One line on the slip. An order carries 1..MAX_ITEMS of them under a single slip number. */
export interface Item {
  material: MaterialKey;
  qty: number;
  unit: Unit;
}

export interface Order {
  id: string;
  no: number;
  party: string;
  /** Empty until someone types it: the office may leave it blank and the godown adds it at the gate. */
  vehicle: string;
  items: Item[];
  status: Status;
  approvedAt: number;
  printedAt?: number;
  printCount: number;
  dispatchedAt?: number;
  cancelledAt?: number;
  /** Loading proof: a small JPEG (or sample SVG) data URL, attached at the godown after printing. */
  photo?: string;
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

export interface ItemInput {
  material: MaterialKey;
  qty: number;
  unit?: Unit | undefined;
}

export type Action =
  | { type: "approve"; id: string; at: number; party: string; vehicle: string; items: ItemInput[] }
  | { type: "vehicle"; id: string; at: number; vehicle: string }
  | { type: "photo"; id: string; at: number; photo: string | null }
  | { type: "print"; id: string; at: number }
  | { type: "dispatch"; id: string; at: number }
  | { type: "undo"; id: string; at: number }
  | { type: "cancel"; id: string; at: number }
  | { type: "reset"; at: number };

export const MAX_ITEMS = 8;
const MAX_ORDERS = 100;
const MAX_QTY = 100_000;
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
/** Only the newest orders keep their photo, so state can never grow without bound. */
const MAX_PHOTOS = 12;
const PHOTO_RE = /^data:image\/(?:jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Accepts only a small base64 JPEG / SVG data URL. Anything else is dropped. */
export function sanitizePhoto(raw: unknown): string | null {
  return typeof raw === "string" && raw.length <= MAX_PHOTO_CHARS && PHOTO_RE.test(raw) ? raw : null;
}

export function unitOf(material: MaterialKey): Unit {
  return MATERIALS[material].unit;
}

export function unitsOf(material: MaterialKey): readonly Unit[] {
  return MATERIALS[material].units;
}

/** Validates and normalises line items. Returns null if the list is empty, too long or any line is bad. */
export function sanitizeItems(raw: unknown): Item[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_ITEMS) return null;
  const items: Item[] = [];
  for (const r of raw as Partial<ItemInput>[]) {
    if (!r || typeof r.material !== "string" || !(r.material in MATERIALS)) return null;
    const qty = typeof r.qty === "number" ? parseQty(String(r.qty)) : null;
    if (qty === null) return null;
    const allowed: readonly Unit[] = unitsOf(r.material);
    const unit = r.unit && allowed.includes(r.unit) ? r.unit : unitOf(r.material);
    items.push({ material: r.material, qty, unit });
  }
  return items;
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
        items: [
          { material: "cement_opc53", qty: 50, unit: "bag" },
          { material: "sand_river", qty: 2, unit: "brass" },
          { material: "steel_tmt12", qty: 500, unit: "kg" },
        ],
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
        items: [{ material: "sand_river", qty: 2, unit: "brass" }],
        status: "dispatched",
        approvedAt: ago(now, 62),
        printedAt: ago(now, 55),
        printCount: 1,
        dispatchedAt: ago(now, 48),
        photo: samplePhoto("MH-13-CX-2290", "#d8b56a"),
        updatedAt: ago(now, 48),
      },
      {
        ...base,
        id: "seed-0102",
        no: 102,
        party: "Kale Infra",
        vehicle: "MH-12-KP-7731",
        items: [{ material: "steel_tmt12", qty: 1.5, unit: "ton" }],
        status: "dispatched",
        approvedAt: ago(now, 118),
        printedAt: ago(now, 110),
        printCount: 1,
        dispatchedAt: ago(now, 101),
        photo: samplePhoto("MH-12-KP-7731", "#7d8791"),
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

/** Keeps photos only on the newest MAX_PHOTOS orders that have one. */
function trimPhotos(state: DemoState): DemoState {
  let kept = 0;
  let changed = false;
  const orders = state.orders.map((o) => {
    if (!o.photo) return o;
    if (++kept <= MAX_PHOTOS) return o;
    changed = true;
    const { photo: _drop, ...rest } = o;
    return rest;
  });
  return changed ? { ...state, orders } : state;
}

/** Applies one action. Invalid or out-of-order actions return the same state object (a no-op). */
export function reduce(state: DemoState, action: Action): DemoState {
  const at = Number.isFinite(action.at) ? action.at : Date.now();
  switch (action.type) {
    case "approve": {
      const party = String(action.party ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
      const rawVehicle = String(action.vehicle ?? "").trim();
      // Blank is allowed (the godown fills it in at the gate); a typed value must be a real plate.
      const vehicle = rawVehicle ? normalizeVehicle(rawVehicle) : "";
      const items = sanitizeItems(action.items);
      if (!party || vehicle === null || !items) return state;
      if (!ID_RE.test(String(action.id)) || state.orders.some((o) => o.id === action.id)) return state;
      const no = state.seq + 1;
      const order: Order = {
        id: action.id,
        no,
        party,
        vehicle,
        items,
        status: "pending",
        approvedAt: at,
        printCount: 0,
        updatedAt: at,
      };
      const orders = [order, ...state.orders].sort((a, b) => b.no - a.no).slice(0, MAX_ORDERS);
      return { rev: state.rev + 1, seq: no, orders };
    }
    case "vehicle": {
      const vehicle = normalizeVehicle(String(action.vehicle ?? ""));
      if (!vehicle) return state;
      // The truck can still change until the load has left the gate.
      return patch(state, action.id, (o) =>
        (o.status === "pending" || o.status === "printed") && o.vehicle !== vehicle
          ? { ...o, vehicle, updatedAt: at }
          : null,
      );
    }
    case "photo": {
      const photo = action.photo === null ? null : sanitizePhoto(action.photo);
      if (action.photo !== null && !photo) return state;
      // Proof is taken while loading, i.e. after the slip is printed and before the load leaves.
      const next = patch(state, action.id, (o) => {
        if (o.status !== "printed") return null;
        if (photo === null) {
          if (!o.photo) return null;
          const { photo: _gone, ...rest } = o;
          return { ...rest, updatedAt: at };
        }
        return { ...o, photo, updatedAt: at };
      });
      return next === state ? state : trimPhotos(next);
    }
    case "print":
      return patch(state, action.id, (o) =>
        // A slip without a vehicle number is useless at the gate, so it cannot be printed yet.
        (o.status === "pending" || o.status === "printed") && o.vehicle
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

const STATUSES: readonly string[] = ["pending", "printed", "dispatched", "cancelled"];

/** Orders saved by the single-material version had `material` + `qty`; steel was always in Ton. */
function migrateOrder(raw: unknown): Order | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.no !== "number" || typeof o.party !== "string") return null;
  if (typeof o.vehicle !== "string" || typeof o.status !== "string" || !STATUSES.includes(o.status)) return null;
  if (typeof o.approvedAt !== "number" || typeof o.updatedAt !== "number") return null;
  let items: Item[] | null = null;
  if (Array.isArray(o.items)) items = sanitizeItems(o.items);
  else if (typeof o.material === "string" && o.material in MATERIALS && typeof o.qty === "number") {
    const material = o.material as MaterialKey;
    items = [{ material, qty: o.qty, unit: material.startsWith("steel") ? "ton" : unitOf(material) }];
  }
  if (!items) return null;
  const { material: _m, qty: _q, photo: rawPhoto, ...rest } = o as Record<string, unknown>;
  const photo = sanitizePhoto(rawPhoto);
  return {
    ...(rest as unknown as Order),
    items,
    printCount: typeof o.printCount === "number" ? o.printCount : 0,
    ...(photo ? { photo } : {}),
  };
}

/** Parses untrusted state (localStorage / WebSocket / Durable Object storage), upgrading old shapes. */
export function normalizeState(v: unknown): DemoState | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (typeof s.rev !== "number" || typeof s.seq !== "number" || !Array.isArray(s.orders)) return null;
  const orders: Order[] = [];
  for (const raw of s.orders) {
    const o = migrateOrder(raw);
    if (!o) return null;
    orders.push(o);
  }
  return { rev: s.rev, seq: s.seq, orders };
}

export function isToday(ts: number, now: number): boolean {
  return ts >= startOfDay(now) && ts < startOfDay(now) + 86_400_000;
}

export function todaysOrders(state: DemoState, now: number): Order[] {
  return state.orders.filter((o) => isToday(o.approvedAt, now)).sort((a, b) => b.no - a.no);
}

/** The most recent thing that happened to an order, for one concise timestamp on cards. */
export function latestEvent(o: Order): { kind: "approved" | "printed" | "dispatched" | "cancelled"; at: number } {
  if (o.status === "dispatched" && o.dispatchedAt) return { kind: "dispatched", at: o.dispatchedAt };
  if (o.status === "cancelled" && o.cancelledAt) return { kind: "cancelled", at: o.cancelledAt };
  if (o.status === "printed" && o.printedAt) return { kind: "printed", at: o.printedAt };
  return { kind: "approved", at: o.approvedAt };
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
