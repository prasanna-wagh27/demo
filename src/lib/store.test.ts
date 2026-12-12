import { describe, expect, it } from "vitest";
import { samplePhoto } from "./photo";
import {
  type Action,
  initialState,
  MAX_ITEMS,
  normalizeState,
  normalizeVehicle,
  parseQty,
  latestEvent,
  reduce,
  summarize,
  todaysOrders,
} from "./store";

const NOW = new Date(2026, 5, 1, 12, 0, 0).getTime();
const approve = (over: Partial<Extract<Action, { type: "approve" }>> = {}): Action => ({
  type: "approve",
  id: "order-aaa111",
  at: NOW,
  party: "  Patil   Builders ",
  vehicle: "mh13ab4521",
  items: [{ material: "cement_opc53", qty: 50 }],
  ...over,
});

describe("multi-item orders", () => {
  const three = [
    { material: "cement_opc53", qty: 50 },
    { material: "sand_river", qty: 2 },
    { material: "steel_tmt12", qty: 500, unit: "kg" },
  ] as const;

  it("sample #104 carries 3 line items on one slip: 50 Bags cement + 2 Brass sand + 500 Kg steel", () => {
    const o = initialState(NOW).orders.find((x) => x.no === 104)!;
    expect(o.items).toEqual([
      { material: "cement_opc53", qty: 50, unit: "bag", rate: 41_000 },
      { material: "sand_river", qty: 2, unit: "brass", rate: 520_000 },
      { material: "steel_tmt12", qty: 500, unit: "kg", rate: 6_600 },
    ]);
  });
  it("approves several items under ONE slip number, in the order given", () => {
    const s0 = initialState(NOW);
    const s = reduce(s0, approve({ items: [...three] }));
    expect(s.orders.filter((o) => o.no === 105)).toHaveLength(1);
    expect(s.seq).toBe(105);
    expect(s.orders[0]!.items.map((i) => [i.material, i.qty, i.unit])).toEqual([
      ["cement_opc53", 50, "bag"],
      ["sand_river", 2, "brass"],
      ["steel_tmt12", 500, "kg"],
    ]);
  });
  it("auto-matches the unit to the material and rejects a unit the material cannot use", () => {
    const s = reduce(
      initialState(NOW),
      approve({
        items: [
          { material: "cement_opc53", qty: 10, unit: "ton" },
          { material: "steel_tmt8", qty: 1.2, unit: "ton" },
          { material: "steel_tmt12", qty: 5 },
        ],
      }),
    );
    expect(s.orders[0]!.items.map((i) => i.unit)).toEqual(["bag", "ton", "kg"]);
  });
  it("requires at least 1 item, at most MAX_ITEMS, and every line valid", () => {
    const s0 = initialState(NOW);
    expect(reduce(s0, approve({ items: [] }))).toBe(s0);
    const tooMany = Array.from({ length: MAX_ITEMS + 1 }, () => ({ material: "cement_ppc" as const, qty: 1 }));
    expect(reduce(s0, approve({ items: tooMany }))).toBe(s0);
    expect(reduce(s0, approve({ items: [...three, { material: "bricks_red", qty: 0 }] }))).toBe(s0);
    expect(reduce(s0, approve({ items: [{ material: "gold" as never, qty: 1 }] }))).toBe(s0);
    expect(reduce(s0, approve({ items: undefined as never }))).toBe(s0);
  });
  it("prints, dispatches and cancels the whole multi-item order as one unit", () => {
    let s = reduce(initialState(NOW), approve({ items: [...three] }));
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW });
    s = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW + 1 });
    expect(s.orders[0]).toMatchObject({ no: 105, status: "dispatched" });
    expect(s.orders[0]!.items).toHaveLength(3);
    expect(summarize(todaysOrders(s, NOW))).toEqual({ approved: 4, pending: 1, dispatched: 3 });
  });
  it("upgrades orders saved by the single-material version (steel stays in Ton)", () => {
    const legacy = {
      rev: 3,
      seq: 5,
      orders: [
        { id: "old-aaaaaa", no: 5, party: "Old Co", vehicle: "MH-12-AA-1111", material: "steel_tmt12", qty: 1.5, status: "pending", approvedAt: NOW, updatedAt: NOW, printCount: 0 },
        { id: "old-bbbbbb", no: 4, party: "Old Co", vehicle: "MH-12-AA-1111", material: "cement_opc53", qty: 50, status: "dispatched", approvedAt: NOW, updatedAt: NOW, printCount: 1 },
      ],
    };
    const s = normalizeState(legacy)!;
    expect(s.orders[0]!.items).toEqual([{ material: "steel_tmt12", qty: 1.5, unit: "ton", rate: 6_600_000 }]);
    expect(s.orders[1]!.items).toEqual([{ material: "cement_opc53", qty: 50, unit: "bag", rate: 41_000 }]);
    expect("material" in s.orders[0]!).toBe(false);
  });
  it("rejects garbage state", () => {
    expect(normalizeState(null)).toBeNull();
    expect(normalizeState({ rev: 1, seq: 1, orders: [{ id: 1 }] })).toBeNull();
  });
});

describe("sample data", () => {
  it("starts with 3 orders: 1 waiting at the godown, 2 dispatched", () => {
    const s = initialState(NOW);
    expect(todaysOrders(s, NOW).map((o) => [o.no, o.status])).toEqual([
      [104, "pending"],
      [103, "dispatched"],
      [102, "dispatched"],
    ]);
    expect(summarize(todaysOrders(s, NOW))).toEqual({ approved: 3, pending: 1, dispatched: 2 });
  });
});

describe("approve", () => {
  it("creates the next numbered, normalised pending order", () => {
    const s = reduce(initialState(NOW), approve());
    const o = s.orders[0]!;
    expect(o).toMatchObject({ no: 105, party: "Patil Builders", vehicle: "MH-13-AB-4521", status: "pending" });
    expect(o.items).toEqual([{ material: "cement_opc53", qty: 50, unit: "bag", rate: 41_000 }]);
    expect(s.seq).toBe(105);
  });
  it("rejects bad input without changing state", () => {
    const s0 = initialState(NOW);
    expect(reduce(s0, approve({ party: "  " }))).toBe(s0);
    expect(reduce(s0, approve({ vehicle: "nope" }))).toBe(s0);
    expect(reduce(s0, approve({ items: [{ material: "cement_opc53", qty: 0 }] }))).toBe(s0);
    expect(reduce(s0, approve({ items: [{ material: "cement_opc53", qty: -3 }] }))).toBe(s0);
    expect(reduce(s0, approve({ id: "x" }))).toBe(s0);
  });
  it("ignores a repeated approve with the same id", () => {
    const s1 = reduce(initialState(NOW), approve());
    expect(reduce(s1, approve())).toBe(s1);
  });
});

describe("gate rules", () => {
  const withOrder = () => reduce(initialState(NOW), approve());
  it("cannot release material before the slip is printed", () => {
    const s = withOrder();
    expect(reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW })).toBe(s);
  });
  it("print then dispatch works, and counts reprints", () => {
    let s = withOrder();
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW + 1000 });
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW + 2000 });
    expect(s.orders[0]).toMatchObject({ status: "printed", printCount: 2, printedAt: NOW + 1000 });
    s = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW + 3000 });
    expect(s.orders[0]).toMatchObject({ status: "dispatched", dispatchedAt: NOW + 3000 });
  });
  it("undo returns a dispatched order to printed", () => {
    let s = withOrder();
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW });
    s = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW });
    s = reduce(s, { type: "undo", id: "order-aaa111", at: NOW });
    expect(s.orders[0]!.status).toBe("printed");
    expect(s.orders[0]!.dispatchedAt).toBeUndefined();
  });
  it("cancelled orders can no longer be printed or dispatched, and leave the totals", () => {
    let s = withOrder();
    s = reduce(s, { type: "cancel", id: "order-aaa111", at: NOW });
    expect(reduce(s, { type: "print", id: "order-aaa111", at: NOW })).toBe(s);
    expect(summarize(todaysOrders(s, NOW))).toEqual({ approved: 3, pending: 1, dispatched: 2 });
  });
  it("a dispatched order cannot be cancelled", () => {
    const s0 = initialState(NOW);
    expect(reduce(s0, { type: "cancel", id: "seed-0103", at: NOW })).toBe(s0);
  });
  it("reset restores sample data and keeps the counter moving", () => {
    const s1 = withOrder();
    const s2 = reduce(s1, { type: "reset", at: NOW });
    expect(todaysOrders(s2, NOW)).toHaveLength(3);
    expect(s2.seq).toBe(104);
    expect(s2.rev).toBeGreaterThan(s1.rev);
  });
});

describe("helpers", () => {
  it("normalises vehicle numbers", () => {
    expect(normalizeVehicle("MH 13 AB 4521")).toBe("MH-13-AB-4521");
    expect(normalizeVehicle("mh-9-a-12")).toBe("MH-09-A-12");
    expect(normalizeVehicle("12345")).toBeNull();
  });
  it("parses quantities", () => {
    expect(parseQty("1.5")).toBe(1.5);
    expect(parseQty("1,5")).toBe(1.5);
    expect(parseQty("0")).toBeNull();
    expect(parseQty("abc")).toBeNull();
  });
});

describe("optional vehicle number", () => {
  const blank = () => reduce(initialState(NOW), approve({ vehicle: "" }));
  it("approves an order with no vehicle yet", () => {
    const s = blank();
    expect(s.orders[0]).toMatchObject({ no: 105, vehicle: "", status: "pending" });
    expect(reduce(initialState(NOW), approve({ vehicle: "   " })).orders[0]!.vehicle).toBe("");
  });
  it("still rejects a typed vehicle that is not a plate", () => {
    const s0 = initialState(NOW);
    expect(reduce(s0, approve({ vehicle: "hello" }))).toBe(s0);
  });
  it("the slip cannot be printed (or the load released) until a vehicle is entered", () => {
    const s = blank();
    expect(reduce(s, { type: "print", id: "order-aaa111", at: NOW })).toBe(s);
    expect(reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW })).toBe(s);
  });
  it("godown adds the vehicle, normalised, then the order prints and dispatches", () => {
    let s = blank();
    s = reduce(s, { type: "vehicle", id: "order-aaa111", at: NOW, vehicle: "mh 14 gh 8812" });
    expect(s.orders[0]!.vehicle).toBe("MH-14-GH-8812");
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW });
    s = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW });
    expect(s.orders[0]).toMatchObject({ status: "dispatched", vehicle: "MH-14-GH-8812" });
  });
  it("the vehicle can be changed while pending or printed, never blanked, never after dispatch", () => {
    let s = reduce(initialState(NOW), approve());
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW });
    const changed = reduce(s, { type: "vehicle", id: "order-aaa111", at: NOW, vehicle: "MH-12-ZZ-9999" });
    expect(changed.orders[0]!.vehicle).toBe("MH-12-ZZ-9999");
    expect(reduce(s, { type: "vehicle", id: "order-aaa111", at: NOW, vehicle: "" })).toBe(s);
    expect(reduce(s, { type: "vehicle", id: "order-aaa111", at: NOW, vehicle: "MH-13-AB-4521" })).toBe(s); // unchanged
    const out = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW });
    expect(reduce(out, { type: "vehicle", id: "order-aaa111", at: NOW, vehicle: "MH-12-ZZ-9999" })).toBe(out);
  });
});

describe("dispatch photo proof", () => {
  const printed = () => {
    const s = reduce(initialState(NOW), approve());
    return reduce(s, { type: "print", id: "order-aaa111", at: NOW });
  };
  const photo = samplePhoto("MH-13-AB-4521");

  it("sample photo is a tiny valid SVG data URL", () => {
    expect(photo.startsWith("data:image/svg+xml;base64,")).toBe(true);
    expect(photo.length).toBeLessThan(6000);
  });
  it("attaches, replaces and removes a photo on a printed order", () => {
    let s = printed();
    s = reduce(s, { type: "photo", id: "order-aaa111", at: NOW, photo });
    expect(s.orders[0]!.photo).toBe(photo);
    s = reduce(s, { type: "photo", id: "order-aaa111", at: NOW, photo: null });
    expect(s.orders[0]!.photo).toBeUndefined();
    expect("photo" in s.orders[0]!).toBe(false);
  });
  it("needs a printed slip first, and is locked once dispatched", () => {
    const pending = reduce(initialState(NOW), approve());
    expect(reduce(pending, { type: "photo", id: "order-aaa111", at: NOW, photo })).toBe(pending);
    let s = reduce(printed(), { type: "photo", id: "order-aaa111", at: NOW, photo });
    s = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW });
    expect(reduce(s, { type: "photo", id: "order-aaa111", at: NOW, photo: null })).toBe(s);
    expect(s.orders[0]!.photo).toBe(photo);
  });
  it("rejects anything that is not a small base64 JPEG/SVG data URL", () => {
    const s = printed();
    for (const bad of [
      "https://evil.example/x.jpg",
      "data:text/html;base64,PHNjcmlwdD4=",
      "data:image/png;base64,AAAA",
      `data:image/jpeg;base64,${"A".repeat(70_000)}`,
      "data:image/jpeg;base64,<script>",
    ]) {
      expect(reduce(s, { type: "photo", id: "order-aaa111", at: NOW, photo: bad })).toBe(s);
    }
    expect(reduce(s, { type: "photo", id: "order-aaa111", at: NOW, photo: 5 as never })).toBe(s);
  });
  it("keeps photos only on the 12 newest orders so state stays small", () => {
    let s = initialState(NOW);
    for (let i = 0; i < 14; i++) {
      const id = `order-${String(i).padStart(6, "0")}`;
      s = reduce(s, approve({ id }));
      s = reduce(s, { type: "print", id, at: NOW });
      s = reduce(s, { type: "photo", id, at: NOW, photo });
    }
    expect(s.orders.filter((o) => o.photo)).toHaveLength(12);
    expect(s.orders[0]!.photo).toBe(photo);
    expect(s.orders.find((o) => o.no === 105)!.photo).toBeUndefined();
  });
  it("survives a round-trip through normalizeState and drops a tampered photo", () => {
    const s = reduce(printed(), { type: "photo", id: "order-aaa111", at: NOW, photo });
    expect(normalizeState(JSON.parse(JSON.stringify(s)))!.orders[0]!.photo).toBe(photo);
    const tampered = JSON.parse(JSON.stringify(s));
    tampered.orders[0].photo = "javascript:alert(1)";
    expect(normalizeState(tampered)!.orders[0]!.photo).toBeUndefined();
  });
  it("sample orders show photo proof on the dispatched loads", () => {
    const o = initialState(NOW).orders;
    expect(o.filter((x) => x.photo).map((x) => x.no)).toEqual([103, 102]);
  });
});

describe("latestEvent", () => {
  it("reports one concise latest timestamp per status", () => {
    let s = reduce(initialState(NOW), approve());
    expect(latestEvent(s.orders[0]!)).toEqual({ kind: "approved", at: NOW });
    s = reduce(s, { type: "print", id: "order-aaa111", at: NOW + 5 });
    expect(latestEvent(s.orders[0]!)).toEqual({ kind: "printed", at: NOW + 5 });
    s = reduce(s, { type: "dispatch", id: "order-aaa111", at: NOW + 9 });
    expect(latestEvent(s.orders[0]!)).toEqual({ kind: "dispatched", at: NOW + 9 });
  });
});
