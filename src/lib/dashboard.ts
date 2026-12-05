/**
 * Pure aggregation for the dashboard: raw rows in, view model out.
 * Every number is derived from real records; missing data stays null.
 */
import { nutrientsForGrams, roundNutrients, sumNutrients, type Nutrients } from "@/lib/calc/nutrition";
import { baselineSteps, summarizeActivity, type ActivityType, type Intensity } from "@/lib/calc/activity";
import { rollingAverage } from "@/lib/calc/body";
import type { AgePolicy } from "@/lib/safety/age";
import type { Range } from "@/lib/calc/energy";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export interface DashboardInput {
  today: string;
  policy: AgePolicy;
  profile: { avgDailySteps: number | null; activityLevel: string | null };
  mealItems: Array<{
    mealType: MealType;
    grams: number;
    kcal100: number;
    protein100: number;
    carbs100: number;
    fat100: number;
    fiber100: number | null;
    isEstimate: boolean;
  }>;
  waterMl: number[];
  steps: number | null;
  activities: Array<{
    id: string;
    type: string;
    customName: string | null;
    durationMin: number;
    intensity: Intensity;
    isPeClass: boolean;
    stepsIncluded: boolean | null;
    workoutId: string | null;
  }>;
  workouts: Array<{ id: string; name: string; startedAt: string | null; finishedAt: string | null }>;
  /** Weigh-ins from roughly the last 30 days. */
  weights: Array<{ date: string; weightKg: number }>;
  morning: {
    sleepHours: number | null;
    sleepQuality: number | null;
    energy: number | null;
    soreness: number | null;
    painNotes: string | null;
    plannedWorkout: string | null;
  } | null;
  eveningDone: boolean;
  goals: { kcal: number | null; proteinG: number | null; fiberG: number | null; waterMl: number | null; steps: number | null } | null;
}

export interface DashboardSummary {
  /** A daily_goals row exists (targets were set). */
  hasGoals: boolean;
  nutrition: {
    totals: Nutrients;
    itemCount: number;
    byMeal: Record<MealType, number>; // kcal per meal
    hasEstimates: boolean;
    /** Calorie reference only for adults with a stored goal; never a limit. */
    kcalTarget: number | null;
    proteinTarget: number | null;
    fiberTarget: number | null;
  };
  water: { totalMl: number; entries: number; targetMl: number | null };
  steps: { value: number | null; target: number | null };
  activity: {
    minutes: number;
    entries: Array<{ id: string; label: string; durationMin: number; intensity: Intensity; isPeClass: boolean }>;
    /** Null for under-18/unknown age: no exercise-calorie numbers shown. */
    additionalKcal: Range | null;
    overlapWarning: boolean;
  };
  workout: { status: "none" | "in_progress" | "done"; name: string | null };
  weight: { latestKg: number | null; latestDate: string | null; avg7Kg: number | null; avgCount: number };
  morning: DashboardInput["morning"];
  checkins: { morningDone: boolean; eveningDone: boolean };
}

const KNOWN_TYPES: readonly string[] = ["walking", "running", "cycling", "swimming", "football", "basketball", "gym", "pe_class", "other"];

export const ACTIVITY_LABELS: Record<string, string> = {
  walking: "Ėjimas",
  running: "Bėgimas",
  cycling: "Dviratis",
  swimming: "Plaukimas",
  football: "Futbolas",
  basketball: "Krepšinis",
  gym: "Sporto salė",
  pe_class: "Kūno kultūros pamoka",
  other: "Kita veikla",
};

export function buildDashboardSummary(input: DashboardInput): DashboardSummary {
  const { policy } = input;

  // ── nutrition
  const perItem = input.mealItems.map((i) => ({
    type: i.mealType,
    n: nutrientsForGrams({ kcal: i.kcal100, protein: i.protein100, carbs: i.carbs100, fat: i.fat100, fiber: i.fiber100 }, i.grams),
  }));
  const byMeal: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  for (const p of perItem) byMeal[p.type] += p.n.kcal;
  for (const k of Object.keys(byMeal) as MealType[]) byMeal[k] = Math.round(byMeal[k]);

  // ── weight (7-day trailing average ending at the latest weigh-in in the last 7 days)
  const sorted = [...input.weights].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted.at(-1) ?? null;
  const rolling = rollingAverage(sorted);
  const latestRolling = rolling.at(-1);
  const sevenDaysAgo = Date.parse(`${input.today}T00:00:00Z`) - 6 * 86_400_000;
  const recent = latest && Date.parse(`${latest.date}T00:00:00Z`) >= sevenDaysAgo;

  // ── activity
  const weightForEnergy = latest?.weightKg ?? null;
  const known = input.activities.map((a) => ({
    id: a.id,
    type: (KNOWN_TYPES.includes(a.type) ? a.type : "other") as ActivityType,
    durationMin: a.durationMin,
    intensity: a.intensity,
    stepsIncluded: a.stepsIncluded,
    workoutId: a.workoutId,
  }));
  const finishedWorkouts = input.workouts
    .filter((w) => w.startedAt && w.finishedAt)
    .map((w) => ({
      id: w.id,
      durationMin: Math.round((Date.parse(w.finishedAt!) - Date.parse(w.startedAt!)) / 60_000),
    }));
  const summary = summarizeActivity({
    steps: input.steps,
    baselineSteps: baselineSteps(input.profile.avgDailySteps, input.profile.activityLevel),
    weightKg: weightForEnergy ?? 70,
    activities: known,
    workouts: finishedWorkouts,
  });
  const showKcal = policy.group === "adult" && weightForEnergy !== null;

  const inProgress = input.workouts.find((w) => w.startedAt && !w.finishedAt);
  const done = input.workouts.find((w) => w.finishedAt);

  return {
    nutrition: {
      totals: roundNutrients(sumNutrients(perItem.map((p) => p.n))),
      itemCount: input.mealItems.length,
      byMeal,
      hasEstimates: input.mealItems.some((i) => i.isEstimate),
      kcalTarget: policy.allowFormulaCalorieTargets ? (input.goals?.kcal ?? null) : null,
      proteinTarget: input.goals?.proteinG ?? null,
      fiberTarget: input.goals?.fiberG ?? null,
    },
    water: {
      totalMl: input.waterMl.reduce((s, x) => s + x, 0),
      entries: input.waterMl.length,
      targetMl: input.goals?.waterMl ?? null,
    },
    steps: { value: input.steps, target: input.goals?.steps ?? null },
    hasGoals: input.goals !== null,
    activity: {
      minutes: summary.totalActiveMinutes,
      entries: input.activities.map((a) => ({
        id: a.id,
        label: a.customName || ACTIVITY_LABELS[a.type] || a.type,
        durationMin: a.durationMin,
        intensity: a.intensity,
        isPeClass: a.isPeClass,
      })),
      additionalKcal: showKcal && summary.totalActiveMinutes + summary.extraSteps > 0 ? summary.additionalKcal : null,
      overlapWarning: summary.warnings.some((w) => w.code === "possible_step_overlap"),
    },
    workout: inProgress
      ? { status: "in_progress", name: inProgress.name }
      : done
        ? { status: "done", name: done.name }
        : { status: "none", name: null },
    weight: {
      latestKg: latest?.weightKg ?? null,
      latestDate: latest?.date ?? null,
      avg7Kg: recent && latestRolling ? latestRolling.avgKg : null,
      avgCount: recent && latestRolling ? latestRolling.n : 0,
    },
    morning: input.morning,
    checkins: { morningDone: input.morning !== null, eveningDone: input.eveningDone },
  };
}
