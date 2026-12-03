export interface WeightPoint {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

/**
 * Trailing 7-day average for each day with a weigh-in. Day-to-day scale
 * changes are mostly water, food volume and glycogen, so the UI shows the
 * trend and never labels a daily change as fat or muscle.
 */
export function rollingAverage(
  points: readonly WeightPoint[],
  windowDays = 7,
): Array<WeightPoint & { avgKg: number; n: number }> {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  return sorted.map((p) => {
    const end = toDay(p.date);
    const win = sorted.filter((q) => {
      const d = toDay(q.date);
      return d <= end && d > end - windowDays;
    });
    const avg = win.reduce((s, q) => s + q.weightKg, 0) / win.length;
    return { ...p, avgKg: Math.round(avg * 100) / 100, n: win.length };
  });
}

export interface LatestWeighIn {
  id: string;
  measuredOn: string;
  weightKg: number | null;
  bodyFatPct: number | null;
}

export type WeighInPlan =
  | { action: "none" }
  | { action: "update"; id: string }
  | { action: "insert" };

/**
 * Decide how saving the profile affects body_metrics: one weigh-in per day
 * from the profile form — edit today's row, add a new one, or do nothing if
 * the value did not change (so re-saving settings never fakes a new entry).
 */
export function planWeighIn(
  latest: LatestWeighIn | null,
  today: string,
  weightKg: number,
  bodyFatPct: number | null,
): WeighInPlan {
  if (latest && latest.weightKg === weightKg && (latest.bodyFatPct ?? null) === bodyFatPct) return { action: "none" };
  if (latest && latest.measuredOn === today) return { action: "update", id: latest.id };
  return { action: "insert" };
}
