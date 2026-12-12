/**
 * Money helpers. Every amount in the app is an integer number of paise, never a float, so totals
 * and ledgers always add up to the paisa. Pure: no DOM, shared with the sync worker.
 */
import type { Item, MaterialKey, Order, Unit } from "./store";

export const MAX_MONEY = 1_000_000_000; // ₹1 crore (in paise) per amount: a sanity cap, not a business rule
const PAISE = 100;

/** Default price list in whole rupees per unit. Offices can override the rate on every line. */
const PRICE_LIST: Record<MaterialKey, Partial<Record<Unit, number>>> = {
  cement_opc53: { bag: 410 },
  cement_ppc: { bag: 390 },
  sand_river: { brass: 5200 },
  sand_crush: { brass: 3800 },
  metal_20: { brass: 4200 },
  steel_tmt12: { kg: 66, ton: 66_000 },
  steel_tmt8: { kg: 67, ton: 67_000 },
  bricks_red: { piece: 9 },
};

/** Default rate in paise for this material in this unit. */
export function defaultRate(material: MaterialKey, unit: Unit): number {
  return (PRICE_LIST[material][unit] ?? 0) * PAISE;
}

/** "410", "1,250.50", "₹ 99" -> paise. Null when it is not a positive amount with at most 2 decimals. */
export function parseMoney(raw: string): number | null {
  const s = raw.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const paise = Math.round(Number(s) * PAISE);
  return paise > 0 && paise <= MAX_MONEY ? paise : null;
}

/** Paise -> the text a person types back into an input ("41000" -> "410"). */
export function moneyInput(paise: number): string {
  return paise % PAISE === 0 ? String(paise / PAISE) : (paise / PAISE).toFixed(2);
}

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,23,456 (decimals only when there are paise). Negative amounts keep their sign in front. */
export function fmtMoney(paise: number): string {
  const abs = Math.abs(paise);
  const body = abs % PAISE === 0 ? inr.format(abs / PAISE) : inr2.format(abs / PAISE);
  return `${paise < 0 ? "-" : ""}₹${body}`;
}

/** Short form for chart axes and tight tiles: ₹950 / ₹12K / ₹1.2L / ₹3.4Cr (lakh and crore, the way it is spoken). */
export function fmtCompact(paise: number, lang: "en" | "mr" = "en"): string {
  const rupees = Math.abs(paise) / PAISE;
  const sign = paise < 0 ? "-" : "";
  const n = (v: number) => String(Math.round(v * 10) / 10);
  const lakh = lang === "mr" ? " लाख" : "L";
  const crore = lang === "mr" ? " कोटी" : "Cr";
  if (rupees >= 1e7) return `${sign}₹${n(rupees / 1e7)}${crore}`;
  if (rupees >= 1e5) return `${sign}₹${n(rupees / 1e5)}${lakh}`;
  if (rupees >= 1e4) return `${sign}₹${n(rupees / 1e3)}K`;
  return `${sign}₹${inr.format(Math.round(rupees))}`;
}

/** One line's amount in paise: qty (up to 2 decimals) x rate (paise per unit), rounded to the paisa. */
export function itemTotal(it: Pick<Item, "qty" | "rate">): number {
  return Math.round(it.qty * it.rate);
}

export function orderTotal(o: Pick<Order, "items">): number {
  let sum = 0;
  for (const it of o.items) sum += itemTotal(it);
  return sum;
}
