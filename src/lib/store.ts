/**
 * Pure dispatch logic: no DOM, no I/O. Shared by the browser and the optional sync worker,
 * so both always compute identical results for the same action.
 */
import { startOfDay } from "./dates";
import { defaultRate, MAX_MONEY, orderTotal } from "./money";
import { cleanName, cleanPhone, partyKey } from "./party";
import { MAX_PHOTO_CHARS } from "./photo";
import { seedState } from "./seed";

export { startOfDay };

export type Status = "pending" | "printed" | "dispatched" | "cancelled";
export type Unit = "bag" | "brass" | "ton" | "kg" | "piece";
/** How money came in. Credit is not a mode: it is simply an order with nothing received yet. */
export type PayMode = "cash" | "upi" | "cheque" | "bank";
export const PAY_MODES: readonly PayMode[] = ["upi", "cash", "cheque", "bank"];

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
  /** Selling rate in paise per `unit`, fixed when the order is approved. */
  rate: number;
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

/** Money received from a party. `payments` is the only source of "received": orders never store it. */
export interface Payment {
  id: string;
  /** partyKey() of the paying party. */
  party: string;
  /** Paise, always > 0. */
  amount: number;
  mode: PayMode;
  at: number;
  /** Set when it was taken against one order; otherwise it is on account and clears the oldest dues first. */
  orderId?: string;
  /** UPI transaction id, cheque number, etc. */
  ref?: string;
}

export interface Party {
  key: string;
  name: string;
  phone: string;
  /** Paise the party already owed before using this system. */
  opening: number;
  /** Paise of credit the office is comfortable giving; 0 means no limit set. */
  limit: number;
}

export interface DemoState {
  /** Monotonic change counter. */
  rev: number;
  /** Last issued order number. */
  seq: number;
  orders: Order[];
  parties: Party[];
  payments: Payment[];
}

export interface ItemInput {
  material: MaterialKey;
  qty: number;
  unit?: Unit | undefined;
  /** Paise per unit; the price list is used when missing. */
  rate?: number | undefined;
}

/** Payment taken at the counter together with the approval. Omit it for a credit sale. */
export interface PayInput {
  mode: PayMode;
  amount: number;
}

export type Action =
  | { type: "approve"; id: string; at: number; party: string; vehicle: string; items: ItemInput[]; pay?: PayInput | undefined }
  | { type: "receive"; id: string; at: number; party: string; amount: number; mode: PayMode; ref?: string | undefined; orderId?: string | undefined }
  | { type: "unpay"; id: string; at: number }
  | { type: "party"; at: number; name: string; phone: string; opening: number; limit: number }
  | { type: "vehicle"; id: string; at: number; vehicle: string }
  | { type: "photo"; id: string; at: number; photo: string | null }
  | { type: "print"; id: string; at: number }
  | { type: "dispatch"; id: string; at: number }
  | { type: "undo"; id: string; at: number }
  | { type: "cancel"; id: string; at: number }
  | { type: "reset"; at: number };

export const MAX_ITEMS = 8;
const MAX_ORDERS = 400;
const MAX_PAYMENTS = 800;
const MAX_PARTIES = 200;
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

/** A positive whole number of paise within the sanity cap. */
const isMoney = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v > 0 && v <= MAX_MONEY;
const isMoneyOrZero = (v: unknown): v is number => v === 0 || isMoney(v);
const isMode = (v: unknown): v is PayMode => typeof v === "string" && (PAY_MODES as readonly string[]).includes(v);
const cleanRef = (raw: unknown) => String(raw ?? "").replace(/[^\p{L}\p{N} ._/#-]/gu, "").trim().slice(0, 40);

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
    const rate = isMoney(r.rate) ? r.rate : defaultRate(r.material, unit);
    items.push({ material: r.material, qty, unit, rate });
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


/** Three orders for today plus 30 days of history, so the dashboard looks alive the moment it opens. */
export function initialState(now: number): DemoState {
  return seedState(now);
}

/** Finds the master record for a party name, if there is one. */
export function findParty(state: Pick<DemoState, "parties">, name: string): Party | undefined {
  const key = partyKey(name);
  return state.parties.find((p) => p.key === key);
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
      const typed = cleanName(action.party);
      const rawVehicle = String(action.vehicle ?? "").trim();
      // Blank is allowed (the godown fills it in at the gate); a typed value must be a real plate.
      const vehicle = rawVehicle ? normalizeVehicle(rawVehicle) : "";
      const items = sanitizeItems(action.items);
      if (!typed || vehicle === null || !items) return state;
      if (!ID_RE.test(String(action.id)) || state.orders.some((o) => o.id === action.id)) return state;
      // A known party keeps its saved spelling; a new one gets a ledger of its own.
      const known = findParty(state, typed);
      if (!known && state.parties.length >= MAX_PARTIES) return state;
      const master: Party = known ?? { key: partyKey(typed), name: typed, phone: "", opening: 0, limit: 0 };
      const party = master.name;
      const total = orderTotal({ items });
      // Money taken at the counter must be a real mode and no more than the bill.
      let paid: Payment | null = null;
      if (action.pay) {
        const { mode, amount } = action.pay;
        if (!isMode(mode) || !isMoney(amount) || amount > total) return state;
        paid = { id: `pay-${action.id}`, party: master.key, amount, mode, at, orderId: action.id };
      }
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
      const sorted = [order, ...state.orders].sort((a, b) => b.no - a.no);
      const orders = sorted.slice(0, MAX_ORDERS);
      // Receipts of orders that fell off the end go with them, so no ledger keeps a payment for a bill it cannot see.
      const gone = new Set(sorted.slice(MAX_ORDERS).map((o) => o.id));
      const all = paid ? [paid, ...state.payments] : state.payments;
      const payments = (gone.size ? all.filter((p) => !p.orderId || !gone.has(p.orderId)) : all).slice(0, MAX_PAYMENTS);
      const parties = known ? state.parties : [...state.parties, master];
      return { rev: state.rev + 1, seq: no, orders, parties, payments };
    }
    case "receive": {
      const master = findParty(state, String(action.party ?? ""));
      if (!master || !isMoney(action.amount) || !isMode(action.mode)) return state;
      if (!ID_RE.test(String(action.id)) || state.payments.some((p) => p.id === action.id)) return state;
      if (action.orderId !== undefined) {
        const o = state.orders.find((x) => x.id === action.orderId);
        if (!o || o.status === "cancelled" || partyKey(o.party) !== master.key) return state;
      }
      const ref = cleanRef(action.ref);
      const payment: Payment = {
        id: action.id,
        party: master.key,
        amount: action.amount,
        mode: action.mode,
        at,
        ...(action.orderId !== undefined ? { orderId: action.orderId } : {}),
        ...(ref ? { ref } : {}),
      };
      return { ...state, rev: state.rev + 1, payments: [payment, ...state.payments].slice(0, MAX_PAYMENTS) };
    }
    case "unpay": {
      if (!state.payments.some((p) => p.id === action.id)) return state;
      return { ...state, rev: state.rev + 1, payments: state.payments.filter((p) => p.id !== action.id) };
    }
    case "party": {
      const name = cleanName(action.name);
      if (!name || !isMoneyOrZero(action.opening) || !isMoneyOrZero(action.limit)) return state;
      const key = partyKey(name);
      const existing = state.parties.find((p) => p.key === key);
      if (!existing && state.parties.length >= MAX_PARTIES) return state;
      const next: Party = { key, name: existing?.name ?? name, phone: cleanPhone(action.phone), opening: action.opening, limit: action.limit };
      const parties = existing ? state.parties.map((p) => (p.key === key ? next : p)) : [...state.parties, next];
      return { ...state, rev: state.rev + 1, parties };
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
    const unit = material.startsWith("steel") ? "ton" : unitOf(material);
    items = [{ material, qty: o.qty, unit, rate: defaultRate(material, unit) }];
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

function migrateParty(raw: unknown): Party | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const name = cleanName(p.name);
  if (!name) return null;
  return {
    key: partyKey(name),
    name,
    phone: cleanPhone(p.phone),
    opening: isMoneyOrZero(p.opening) ? p.opening : 0,
    limit: isMoneyOrZero(p.limit) ? p.limit : 0,
  };
}

function migratePayment(raw: unknown): Payment | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== "string" || !ID_RE.test(p.id) || typeof p.party !== "string") return null;
  if (!isMoney(p.amount) || !isMode(p.mode) || typeof p.at !== "number" || !Number.isFinite(p.at)) return null;
  const ref = cleanRef(p.ref);
  return {
    id: p.id,
    party: partyKey(p.party),
    amount: p.amount,
    mode: p.mode,
    at: p.at,
    ...(typeof p.orderId === "string" ? { orderId: p.orderId } : {}),
    ...(ref ? { ref } : {}),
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
  // Older saves had no parties or payments; every order's party still gets a ledger.
  const parties: Party[] = [];
  const seen = new Set<string>();
  const addParty = (p: Party) => {
    if (!seen.has(p.key)) {
      seen.add(p.key);
      parties.push(p);
    }
  };
  for (const raw of Array.isArray(s.parties) ? s.parties : []) {
    const p = migrateParty(raw);
    if (p) addParty(p);
  }
  for (const o of orders) addParty({ key: partyKey(o.party), name: o.party, phone: "", opening: 0, limit: 0 });
  const ids = new Set<string>();
  const payments: Payment[] = [];
  for (const raw of Array.isArray(s.payments) ? s.payments : []) {
    const p = migratePayment(raw);
    if (p && seen.has(p.party) && !ids.has(p.id)) {
      ids.add(p.id);
      payments.push(p);
    }
  }
  return { rev: s.rev, seq: s.seq, orders, parties, payments };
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
