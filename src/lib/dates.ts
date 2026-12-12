export const DAY_MS = 86_400_000;

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Midnight at the start of the day `n` days before the day that contains `now`. */
export function daysAgo(now: number, n: number): number {
  const d = new Date(startOfDay(now));
  d.setDate(d.getDate() - n);
  return d.getTime();
}
