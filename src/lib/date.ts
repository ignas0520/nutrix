export const APP_TIMEZONE = "Europe/Vilnius";

/** ISO date (YYYY-MM-DD) for an instant, in the Vilnius timezone. */
export function toVilniusDate(instant: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(iso: string): { y: number; m: number; d: number } {
  const match = ISO_DATE.exec(iso);
  if (!match) throw new Error(`Invalid ISO date: ${iso}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** Whole years between a birth date and a reference date (both YYYY-MM-DD). */
export function ageOn(dateOfBirth: string, onDate: string): number {
  const b = parseIsoDate(dateOfBirth);
  const o = parseIsoDate(onDate);
  let age = o.y - b.y;
  if (o.m < b.m || (o.m === b.m && o.d < b.d)) age -= 1;
  return age;
}

/** Add days to an ISO date without timezone drift. */
export function addDays(iso: string, days: number): string {
  const { y, m, d } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Monday of the ISO week containing the date. */
export function weekStart(iso: string): string {
  const { y, m, d } = parseIsoDate(iso);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(iso, dow === 0 ? -6 : 1 - dow);
}
