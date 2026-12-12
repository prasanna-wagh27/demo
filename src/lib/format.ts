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
