import { describe, expect, it } from "vitest";
import {
  type Action,
  initialState,
  MAX_ITEMS,
  normalizeState,
  normalizeVehicle,
  parseQty,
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
      { material: "cement_opc53", qty: 50, unit: "bag" },
      { material: "sand_river", qty: 2, unit: "brass" },
      { material: "steel_tmt12", qty: 500, unit: "kg" },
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
    expect(s.orders[0]!.items).toEqual([{ material: "steel_tmt12", qty: 1.5, unit: "ton" }]);
    expect(s.orders[1]!.items).toEqual([{ material: "cement_opc53", qty: 50, unit: "bag" }]);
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
    expect(s.orders.map((o) => [o.no, o.status])).toEqual([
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
    expect(o.items).toEqual([{ material: "cement_opc53", qty: 50, unit: "bag" }]);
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
    expect(s2.orders).toHaveLength(3);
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
