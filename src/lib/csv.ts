import { type Books, type DayStat, ledgerRows, type PartyBook } from "./books";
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

const rupees = (paise: number) => (paise / 100).toFixed(2);
const stamp = (ts: number) =>
  new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const toCsv = (rows: (string | number)[][]) => `﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;

/** One row per day: how much was sold, how much of it is collected, and the cash that came in. */
export function dailySalesCsv(days: DayStat[]): string {
  const rows: (string | number)[][] = [["Date", "Orders", "Sales (Rs)", "Collected (Rs)", "Still due (Rs)", "Cash received that day (Rs)"]];
  for (const d of days) rows.push([stamp(d.start), d.orders, rupees(d.sales), rupees(d.collected), rupees(d.due), rupees(d.received)]);
  return toCsv(rows);
}

/** A party's account statement, oldest first, with the running balance. */
export function statementCsv(book: PartyBook, books: Books): string {
  const rows: (string | number)[][] = [["Date", "Details", "Billed (Rs)", "Received (Rs)", "Balance (Rs)"]];
  for (const r of ledgerRows(book, books)) {
    const detail =
      r.kind === "opening"
        ? "Opening balance"
        : r.kind === "order"
          ? `Slip GD-${r.order.no}`
          : `Payment ${r.payment.mode.toUpperCase()}${r.payment.ref ? ` ${r.payment.ref}` : ""}${r.payment.orderId ? "" : " (on account)"}`;
    rows.push([r.kind === "opening" ? "" : stamp(r.at), detail, r.debit ? rupees(r.debit) : "", r.credit ? rupees(r.credit) : "", rupees(r.balance)]);
  }
  return toCsv(rows);
}
