import { describe, expect, it } from "vitest";
import { type Action, initialState, normalizeVehicle, parseQty, reduce, summarize, todaysOrders } from "./store";

const NOW = new Date(2026, 5, 1, 12, 0, 0).getTime();
const approve = (over: Partial<Extract<Action, { type: "approve" }>> = {}): Action => ({
  type: "approve",
  id: "order-aaa111",
  at: NOW,
  party: "  Patil   Builders ",
  vehicle: "mh13ab4521",
  material: "cement_opc53",
  qty: 50,
  ...over,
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
    expect(o).toMatchObject({ no: 105, party: "Patil Builders", vehicle: "MH-13-AB-4521", status: "pending", qty: 50 });
    expect(s.seq).toBe(105);
  });
  it("rejects bad input without changing state", () => {
    const s0 = initialState(NOW);
    expect(reduce(s0, approve({ party: "  " }))).toBe(s0);
    expect(reduce(s0, approve({ vehicle: "nope" }))).toBe(s0);
    expect(reduce(s0, approve({ qty: 0 }))).toBe(s0);
    expect(reduce(s0, approve({ qty: -3 }))).toBe(s0);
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
