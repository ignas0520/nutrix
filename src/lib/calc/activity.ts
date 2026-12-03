import type { Range } from "./energy";

export type Intensity = "light" | "moderate" | "vigorous";

export const ACTIVITY_TYPES = [
  "walking",
  "running",
  "cycling",
  "swimming",
  "football",
  "basketball",
  "gym",
  "pe_class",
  "other",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Approximate MET values (Compendium of Physical Activities). */
const MET: Record<ActivityType, Record<Intensity, number>> = {
  walking: { light: 2.8, moderate: 3.5, vigorous: 5.0 },
  running: { light: 7.0, moderate: 9.8, vigorous: 11.5 },
  cycling: { light: 4.0, moderate: 6.8, vigorous: 10.0 },
  swimming: { light: 5.0, moderate: 7.0, vigorous: 9.8 },
  football: { light: 5.0, moderate: 7.0, vigorous: 10.0 },
  basketball: { light: 4.5, moderate: 6.5, vigorous: 8.0 },
  gym: { light: 3.5, moderate: 5.0, vigorous: 6.0 },
  pe_class: { light: 3.0, moderate: 4.5, vigorous: 6.5 },
  other: { light: 3.0, moderate: 4.5, vigorous: 7.0 },
};

/** Activities done on foot whose steps a phone or watch would usually count. */
const ON_FOOT: ReadonlySet<ActivityType> = new Set(["walking", "running", "football", "basketball", "pe_class"]);

/** Rough step cadence (steps/min) used to remove overlap from the step count. */
const CADENCE: Record<Intensity, number> = { light: 80, moderate: 110, vigorous: 150 };

/** Net kcal per step per kg above rest (about 0.028 kcal/step at 70 kg). */
const NET_KCAL_PER_STEP_PER_KG = 0.0004;

/** Wide band: MET and step-based estimates are population averages. */
const ACTIVITY_UNCERTAINTY = 0.3;

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  durationMin: number;
  intensity: Intensity;
  /** true = its steps are in the day's step count; false = not; null = user did not say. */
  stepsIncluded: boolean | null;
  workoutId: string | null;
}

export interface WorkoutEntry {
  id: string;
  durationMin: number | null;
}

export type ActivityWarning =
  | { code: "possible_step_overlap"; activityId: string }
  | { code: "duplicate_workout_link"; activityId: string; workoutId: string }
  | { code: "workout_without_duration"; workoutId: string };

export interface ActivitySummary {
  steps: number;
  baselineSteps: number;
  /** Steps after removing those attributed to separately logged activities. */
  stepsAfterOverlap: number;
  extraSteps: number;
  totalActiveMinutes: number;
  /** Net additional energy above baseline, as an estimate range. */
  additionalKcal: Range;
  perActivity: Array<{ id: string; kcalMid: number; countedVia: "met" | "skipped_duplicate" }>;
  warnings: ActivityWarning[];
}

const netMetKcal = (met: number, kg: number, minutes: number) => Math.max(0, met - 1) * kg * (minutes / 60);

/**
 * Daily activity summary with explicit double-counting rules:
 *  1. Steps up to `baselineSteps` belong to the baseline (lifestyle PAL) and are not added.
 *  2. On-foot activities with stepsIncluded true/null: their estimated steps are
 *     removed from the step count, then the activity is counted via MET. If the
 *     user did not say (null) we assume included (never double counts) and warn.
 *  3. Several activity logs pointing at the same workout count once.
 *  4. A gym workout with no linked activity log is counted once as gym.
 */
export function summarizeActivity(input: {
  steps: number | null;
  baselineSteps: number;
  weightKg: number;
  activities: readonly ActivityEntry[];
  workouts?: readonly WorkoutEntry[];
  gymIntensity?: Intensity;
}): ActivitySummary {
  const { weightKg, baselineSteps } = input;
  const steps = Math.max(0, input.steps ?? 0);
  const warnings: ActivityWarning[] = [];
  const perActivity: ActivitySummary["perActivity"] = [];
  const seenWorkouts = new Set<string>();

  let overlapSteps = 0;
  let activityKcal = 0;
  let minutes = 0;

  for (const a of input.activities) {
    if (a.workoutId) {
      if (seenWorkouts.has(a.workoutId)) {
        warnings.push({ code: "duplicate_workout_link", activityId: a.id, workoutId: a.workoutId });
        perActivity.push({ id: a.id, kcalMid: 0, countedVia: "skipped_duplicate" });
        continue;
      }
      seenWorkouts.add(a.workoutId);
    }
    if (ON_FOOT.has(a.type) && a.stepsIncluded !== false) {
      overlapSteps += a.durationMin * CADENCE[a.intensity];
      if (a.stepsIncluded === null) warnings.push({ code: "possible_step_overlap", activityId: a.id });
    }
    const kcal = netMetKcal(MET[a.type][a.intensity], weightKg, a.durationMin);
    activityKcal += kcal;
    minutes += a.durationMin;
    perActivity.push({ id: a.id, kcalMid: Math.round(kcal), countedVia: "met" });
  }

  for (const w of input.workouts ?? []) {
    if (seenWorkouts.has(w.id)) continue;
    if (!w.durationMin) {
      warnings.push({ code: "workout_without_duration", workoutId: w.id });
      continue;
    }
    activityKcal += netMetKcal(MET.gym[input.gymIntensity ?? "moderate"], weightKg, w.durationMin);
    minutes += w.durationMin;
  }

  const stepsAfterOverlap = Math.max(0, steps - overlapSteps);
  const extraSteps = Math.max(0, stepsAfterOverlap - baselineSteps);
  const stepKcal = extraSteps * NET_KCAL_PER_STEP_PER_KG * weightKg;
  const mid = activityKcal + stepKcal;

  return {
    steps,
    baselineSteps,
    stepsAfterOverlap,
    extraSteps,
    totalActiveMinutes: minutes,
    additionalKcal: {
      low: Math.round(mid * (1 - ACTIVITY_UNCERTAINTY)),
      mid: Math.round(mid),
      high: Math.round(mid * (1 + ACTIVITY_UNCERTAINTY)),
    },
    perActivity,
    warnings,
  };
}

/** Typical daily steps for a lifestyle level, used only when the user gave no average. */
const DEFAULT_BASELINE_STEPS: Record<string, number> = {
  sedentary: 4000,
  light: 6000,
  moderate: 8000,
  active: 10000,
  very_active: 12000,
};

/**
 * Steps that belong to the user's normal day (already inside the lifestyle
 * PAL). Prefers their own stated average.
 */
export function baselineSteps(avgDailySteps: number | null, activityLevel: string | null): number {
  if (avgDailySteps !== null && avgDailySteps >= 0) return avgDailySteps;
  return DEFAULT_BASELINE_STEPS[activityLevel ?? ""] ?? 6000;
}
