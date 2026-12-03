import "server-only";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getDiaryDay } from "@/server/dal/nutrition";
import { isAiConfigured } from "@/server/ai";
import { addDays } from "@/lib/date";
import { agePolicy } from "@/lib/safety/age";
import { trendChange, weightSeries, type BodyEntry } from "@/lib/body-progress";
import { eveningInsights, morningInsights, type EveningRecord, type Insight, type MorningRecord, type RecentContext } from "@/lib/checkins";

export interface CheckinDay {
  date: string;
  morning: (MorningRecord & { aiAnalysis: string | null; aiGeneratedAt: string | null; submittedAt: string }) | null;
  evening: (EveningRecord & { aiReflection: string | null; aiGeneratedAt: string | null; submittedAt: string }) | null;
  history: MorningRecord[];
  context: RecentContext;
  foodToday: RecentContext["yesterdayFood"];
  morningInsights: Insight[];
  eveningInsights: Insight[];
  isMinor: boolean;
  age: number | null;
  aiConfigured: boolean;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return res.data as T;
}

export const toMorning = (r: Record<string, unknown>): MorningRecord => ({
  date: r.day as string,
  sleepHours: num(r.sleep_hours),
  sleepQuality: num(r.sleep_quality),
  energy: num(r.energy),
  mood: str(r.mood),
  soreness: num(r.soreness),
  painNotes: str(r.pain_notes),
  plannedWorkout: str(r.planned_workout),
  weightKg: num(r.weight_kg),
  notes: str(r.notes),
});

export const toEvening = (r: Record<string, unknown>): EveningRecord => ({
  date: r.day as string,
  workoutDone: (r.workout_done as boolean | null) ?? null,
  energy: num(r.energy),
  nutritionRating: num(r.nutrition_rating),
  mealSatisfaction: num(r.meal_satisfaction),
  mood: str(r.mood),
  painNotes: str(r.pain_notes),
  wentWell: str(r.went_well),
  improveTomorrow: str(r.improve_tomorrow),
});

/** Recent workouts, food, steps and weight trend used for insights and AI. */
export async function getRecentContext(date: string): Promise<{ context: RecentContext; foodToday: RecentContext["yesterdayFood"] }> {
  const { user, supabase } = await requireUser();
  const [workouts, steps, weights, yesterday, today] = await Promise.all([
    supabase
      .from("workouts")
      .select("day, name, workout_exercises(exercise_library(muscle_group))")
      .eq("user_id", user.id)
      .eq("is_template", false)
      .not("finished_at", "is", null)
      .gte("day", addDays(date, -3))
      .lt("day", date),
    supabase.from("step_logs").select("steps").eq("user_id", user.id).gte("day", addDays(date, -7)).lt("day", date),
    supabase
      .from("body_metrics")
      .select("measured_on, weight_kg")
      .eq("user_id", user.id)
      .gte("measured_on", addDays(date, -30))
      .lte("measured_on", date)
      .not("weight_kg", "is", null),
    getDiaryDay(addDays(date, -1)),
    getDiaryDay(date),
  ]);
  const w = check(workouts, "treniruotės") as unknown as Array<{ day: string; name: string; workout_exercises: Array<{ exercise_library: { muscle_group: string } | null }> }>;
  const s = check(steps, "žingsniai") as Array<{ steps: number }>;
  const bw = check(weights, "svoris") as Array<{ measured_on: string; weight_kg: unknown }>;
  const entries: BodyEntry[] = bw.map((r, i) => ({
    id: String(i),
    date: r.measured_on,
    weightKg: Number(r.weight_kg),
    bodyFatPct: null,
    waistCm: null,
    chestCm: null,
    armCm: null,
    thighCm: null,
    custom: {},
    notes: null,
    photoPath: null,
  }));
  const trend = trendChange(weightSeries(entries, "30", date));
  const food = (d: Awaited<ReturnType<typeof getDiaryDay>>) => (d.itemCount ? { kcal: d.totals.kcal, proteinG: d.totals.protein, items: d.itemCount } : null);
  return {
    context: {
      recentWorkouts: w.map((x) => ({
        date: x.day,
        name: x.name,
        muscleGroups: [...new Set(x.workout_exercises.flatMap((we) => (we.exercise_library ? [we.exercise_library.muscle_group] : [])))],
      })),
      yesterdayFood: food(yesterday),
      avgSteps: s.length ? Math.round(s.reduce((a, b) => a + b.steps, 0) / s.length) : null,
      weightTrendKg: trend && trend.days >= 7 ? trend.kg : null,
    },
    foodToday: food(today),
  };
}

export async function getCheckinDay(date: string): Promise<CheckinDay> {
  const { user, supabase } = await requireUser();
  const { profile } = await getProfile();
  const [morningRes, eveningRes, historyRes, recent] = await Promise.all([
    supabase.from("morning_checkins").select("*").eq("user_id", user.id).eq("day", date).maybeSingle(),
    supabase.from("evening_checkins").select("*").eq("user_id", user.id).eq("day", date).maybeSingle(),
    supabase.from("morning_checkins").select("*").eq("user_id", user.id).lt("day", date).gte("day", addDays(date, -14)).order("day", { ascending: false }),
    getRecentContext(date),
  ]);
  const mRow = check(morningRes, "rytinė apklausa") as Record<string, unknown> | null;
  const eRow = check(eveningRes, "vakarinė apklausa") as Record<string, unknown> | null;
  const history = (check(historyRes, "apklausų istorija") as Array<Record<string, unknown>>).map(toMorning);
  const morning = mRow ? { ...toMorning(mRow), aiAnalysis: str(mRow.ai_analysis), aiGeneratedAt: str(mRow.ai_generated_at), submittedAt: mRow.submitted_at as string } : null;
  const evening = eRow ? { ...toEvening(eRow), aiReflection: str(eRow.ai_reflection), aiGeneratedAt: str(eRow.ai_generated_at), submittedAt: eRow.submitted_at as string } : null;
  const policy = agePolicy(profile.date_of_birth, date);
  return {
    date,
    morning,
    evening,
    history,
    context: recent.context,
    foodToday: recent.foodToday,
    morningInsights: morning ? morningInsights(morning, history, recent.context) : [],
    eveningInsights: evening ? eveningInsights(evening, morning) : [],
    isMinor: policy.group !== "adult",
    age: policy.age,
    aiConfigured: isAiConfigured(),
  };
}
