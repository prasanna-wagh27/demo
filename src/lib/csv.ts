import { fmtQty } from "./format";
import type { Order } from "./store";
import { DICTIONARIES } from "./translations";
import { UNIT_KEYS } from "./i18n";

const cell = (v: string | number) => {
  let s = String(v);
  // Stop spreadsheet apps from running a party name like "=1+1" as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const clock = (ts: number | undefined) =>
  ts ? new Date(ts).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase() : "";

/** English text so the file reads the same on any machine; one row per dispatched load. */
export function gateLogCsv(orders: Order[]): string {
  const en = DICTIONARIES.en;
  const rows = [["Slip", "Party", "Vehicle", "Approved items", "Photo proof", "Approved at", "Slip printed at", "Dispatched at"]];
  for (const o of orders) {
    const items = o.items
      .map((it) => `${fmtQty(it.qty)} ${en[UNIT_KEYS[it.unit][it.qty === 1 ? 0 : 1]]} ${en[`mat.${it.material}`]}`)
      .join("; ");
    rows.push([`GD-${o.no}`, o.party, o.vehicle, items, o.photo ? "Yes" : "No", clock(o.approvedAt), clock(o.printedAt), clock(o.dispatchedAt)]);
  }
  // BOM so Excel opens it as UTF-8; CRLF per RFC 4180.
  return `﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
