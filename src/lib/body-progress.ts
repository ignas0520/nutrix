/**
 * Body progress maths. Day-to-day scale changes are mostly water, food in
 * the gut and glycogen, so everything here works with the trailing 7-day
 * average and never labels a change as fat or muscle.
 */
import { addDays, weekStart } from "@/lib/date";
import { rollingAverage } from "@/lib/calc/body";

export const RANGES = [
  { id: "7", days: 7, label: "7 d." },
  { id: "30", days: 30, label: "30 d." },
  { id: "90", days: 90, label: "90 d." },
  { id: "all", days: null, label: "Visi" },
] as const;
export type RangeId = (typeof RANGES)[number]["id"];

export const MEASUREMENT_KEYS = ["waist", "chest", "arm", "thigh"] as const;
export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];
export const MEASUREMENT_LABELS: Record<MeasurementKey, string> = {
  waist: "Juosmuo",
  chest: "Krūtinė",
  arm: "Ranka",
  thigh: "Šlaunis",
};

export interface BodyEntry {
  id: string;
  date: string;
  weightKg: number | null;
  bodyFatPct: number | null;
  waistCm: number | null;
  chestCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  custom: Record<string, number>;
  notes: string | null;
  photoPath: string | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** One weight per day: several weigh-ins on the same day are averaged. */
export function dailyWeights(entries: readonly BodyEntry[]): Array<{ date: string; weightKg: number }> {
  const byDay = new Map<string, number[]>();
  for (const e of entries) {
    if (e.weightKg === null) continue;
    byDay.set(e.date, [...(byDay.get(e.date) ?? []), e.weightKg]);
  }
  return [...byDay.entries()]
    .map(([date, ws]) => ({ date, weightKg: r2(ws.reduce((s, w) => s + w, 0) / ws.length) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function rangeStart(range: RangeId, today: string): string | null {
  const r = RANGES.find((x) => x.id === range)!;
  return r.days === null ? null : addDays(today, -(r.days - 1));
}

export interface WeightPoint {
  date: string;
  weightKg: number;
  /** Trailing 7-day average, computed from ALL data (so the first points in a range are correct). */
  avgKg: number;
  n: number;
}

export function weightSeries(entries: readonly BodyEntry[], range: RangeId, today: string): WeightPoint[] {
  const start = rangeStart(range, today);
  return rollingAverage(dailyWeights(entries)).filter((p) => (start === null || p.date >= start) && p.date <= today);
}

export interface TrendChange {
  /** Change of the 7-day average from the first to the last point in range. */
  kg: number;
  fromDate: string;
  toDate: string;
  days: number;
  /** Less than ~2 weeks of data: the number is shown but flagged as unreliable. */
  reliable: boolean;
}

export function trendChange(series: readonly WeightPoint[]): TrendChange | null {
  if (series.length < 2) return null;
  const first = series[0]!;
  const last = series.at(-1)!;
  const days = Math.round((Date.parse(`${last.date}T00:00:00Z`) - Date.parse(`${first.date}T00:00:00Z`)) / 86_400_000);
  if (days < 1) return null;
  return { kg: r2(last.avgKg - first.avgKg), fromDate: first.date, toDate: last.date, days, reliable: days >= 14 && series.length >= 6 };
}

export interface WeekAverage {
  weekStart: string;
  avgKg: number;
  count: number;
}

/** Mean weight per ISO week (Monday start), newest first. */
export function weeklyAverages(entries: readonly BodyEntry[], maxWeeks = 8): WeekAverage[] {
  const byWeek = new Map<string, number[]>();
  for (const d of dailyWeights(entries)) {
    const w = weekStart(d.date);
    byWeek.set(w, [...(byWeek.get(w) ?? []), d.weightKg]);
  }
  return [...byWeek.entries()]
    .map(([ws, list]) => ({ weekStart: ws, avgKg: r2(list.reduce((s, x) => s + x, 0) / list.length), count: list.length }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .slice(0, maxWeeks);
}

/** Value of a standard or custom measurement on an entry. */
export function measurementValue(e: BodyEntry, key: string): number | null {
  switch (key) {
    case "waist":
      return e.waistCm;
    case "chest":
      return e.chestCm;
    case "arm":
      return e.armCm;
    case "thigh":
      return e.thighCm;
    case "bodyFat":
      return e.bodyFatPct;
    default:
      return e.custom[key] ?? null;
  }
}

export interface MeasurementSummary {
  key: string;
  label: string;
  unit: string;
  latest: number;
  latestDate: string;
  /** Change from the first value in range to the latest; null with one value. */
  change: number | null;
  points: Array<{ date: string; value: number }>;
}

/** All measurements the user has recorded (standard + custom + body fat), for a range. */
export function measurementSummaries(entries: readonly BodyEntry[], range: RangeId, today: string): MeasurementSummary[] {
  const start = rangeStart(range, today);
  const inRange = [...entries].filter((e) => (start === null || e.date >= start) && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const customKeys = [...new Set(entries.flatMap((e) => Object.keys(e.custom)))].sort((a, b) => a.localeCompare(b, "lt"));
  const keys: Array<{ key: string; label: string; unit: string }> = [
    ...MEASUREMENT_KEYS.map((k) => ({ key: k, label: MEASUREMENT_LABELS[k], unit: "cm" })),
    { key: "bodyFat", label: "Riebalai", unit: "%" },
    ...customKeys.map((k) => ({ key: k, label: k, unit: "cm" })),
  ];
  const out: MeasurementSummary[] = [];
  for (const k of keys) {
    const points = inRange.flatMap((e) => {
      const v = measurementValue(e, k.key);
      return v === null ? [] : [{ date: e.date, value: v }];
    });
    if (points.length === 0) continue;
    const latest = points.at(-1)!;
    out.push({
      ...k,
      latest: latest.value,
      latestDate: latest.date,
      change: points.length > 1 ? r2(latest.value - points[0]!.value) : null,
      points,
    });
  }
  return out;
}
