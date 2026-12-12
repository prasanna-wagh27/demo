const qtyFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export const fmtQty = (n: number) => qtyFmt.format(n);

export function fmtTime(ts: number | undefined): string {
  if (!ts) return "–";
  return new Date(ts)
    .toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
    .toUpperCase();
}

export const slipNo = (no: number) => `GD-${no}`;

/** "MH-13-AB-4521" -> same, "" -> "–" for orders still waiting for a truck number. */
export const fmtVehicle = (v: string) => v || "–";

type Lang = "en" | "mr";
/** Latin digits in both languages, so dates read like the ₹ amounts next to them. */
export const locale = (lang: Lang) => (lang === "mr" ? "mr-IN-u-nu-latn" : "en-IN");

/** "Sat, 12 Dec" */
export const fmtDay = (ts: number, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { weekday: "short", day: "numeric", month: "short" }).format(ts);

/** "12 Dec" */
export const fmtDate = (ts: number, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short" }).format(ts);

/** Whole calendar days between two instants, never negative. */
export const daysBetween = (from: number, to: number) => {
  const a = new Date(from).setHours(0, 0, 0, 0);
  const b = new Date(to).setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((b - a) / 86_400_000));
};
