import { describe, expect, it } from "vitest";
import { gateLogCsv } from "./csv";
import { initialState } from "./store";

const NOW = new Date(2026, 5, 1, 12, 0, 0).getTime();

describe("dispatch log CSV", () => {
  const rows = initialState(NOW).orders.filter((o) => o.status === "dispatched");
  const text = gateLogCsv(rows);
  const lines = text.replace("﻿", "").trim().split("\r\n");

  it("starts with a BOM and a header, then one row per dispatched load", () => {
    expect(text.startsWith("﻿")).toBe(true);
    expect(lines[0]).toBe("Slip,Party,Vehicle,Approved items,Photo proof,Approved at,Slip printed at,Dispatched at");
    expect(lines).toHaveLength(1 + rows.length);
  });
  it("writes slip, vehicle, English items and photo flag", () => {
    expect(lines[1]).toContain("GD-103,Jadhav Constructions,MH-13-CX-2290,2 Brass River Sand,Yes,");
    expect(lines[2]).toContain("1.5 Ton 12mm TMT Steel");
  });
  it("quotes commas and neutralises spreadsheet formulas", () => {
    const o = { ...rows[0]!, party: '=HYPERLINK("x"), Co' };
    const row = gateLogCsv([o]).split("\r\n")[1]!;
    expect(row).toContain(`"'=HYPERLINK(""x""), Co"`);
  });
});
