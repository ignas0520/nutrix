import "server-only";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getDiaryDay } from "@/server/dal/nutrition";
import { addDays } from "@/lib/date";
import { agePolicy } from "@/lib/safety/age";
import { baselineSteps, summarizeActivity, ACTIVITY_TYPES, type ActivitySummary, type ActivityType, type Intensity } from "@/lib/calc/activity";
import { activityMinutes, buildEnergyOverview, type EnergyOverview } from "@/lib/energy-overview";
import type { ActivityLevel } from "@/lib/calc/energy";

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  customName: string | null;
  durationMin: number;
  intensity: Intensity;
  isPeClass: boolean;
  stepsIncluded: boolean | null;
  notes: string | null;
  workoutId: string | null;
}

export interface StepPoint {
  date: string;
  steps: number | null;
}

export interface ActivityDay {
  date: string;
  steps: number | null;
  baselineSteps: number;
  baselineFromProfile: boolean;
  activities: ActivityEntry[];
  summary: ActivitySummary;
  energy: EnergyOverview;
  history: StepPoint[];
  isMinor: boolean;
  age: number | null;
  hasWeight: boolean;
}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return res.data as T;
}

const toType = (t: string): ActivityType => ((ACTIVITY_TYPES as readonly string[]).includes(t) ? (t as ActivityType) : "other");

export async function getActivityDay(date: string): Promise<ActivityDay> {
  const { user, supabase } = await requireUser();
  const { profile } = await getProfile();
  const uid = user.id;
  const from14 = addDays(date, -13);
  const from7 = addDays(date, -6);

  const [stepsRes, actsRes, weekActsRes, workoutsRes, weightRes, diary] = await Promise.all([
    supabase.from("step_logs").select("day, steps").eq("user_id", uid).gte("day", from14).lte("day", date),
    supabase
      .from("activity_logs")
      .select("id, activity_type, custom_name, duration_min, intensity, is_pe_class, steps_included, notes, workout_id")
      .eq("user_id", uid)
      .eq("day", date)
      .order("created_at"),
    supabase.from("activity_logs").select("duration_min, intensity").eq("user_id", uid).gte("day", from7).lte("day", date),
    supabase
      .from("workouts")
      .select("id, started_at, finished_at")
      .eq("user_id", uid)
      .eq("day", date)
      .eq("is_template", false),
    supabase
      .from("body_metrics")
      .select("weight_kg")
      .eq("user_id", uid)
      .lte("measured_on", date)
      .not("weight_kg", "is", null)
      .order("measured_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getDiaryDay(date),
  ]);

  const stepRows = check(stepsRes, "žingsniai") as Array<{ day: string; steps: number }>;
  const byDay = new Map(stepRows.map((r) => [r.day, r.steps]));
  const history: StepPoint[] = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(from14, i);
    return { date: d, steps: byDay.get(d) ?? null };
  });
  const steps = byDay.get(date) ?? null;

  const activities: ActivityEntry[] = (
    check(actsRes, "veiklos") as Array<{
      id: string;
      activity_type: string;
      custom_name: string | null;
      duration_min: number;
      intensity: Intensity;
      is_pe_class: boolean;
      steps_included: boolean | null;
      notes: string | null;
      workout_id: string | null;
    }>
  ).map((a) => ({
    id: a.id,
    type: toType(a.activity_type),
    customName: a.custom_name,
    durationMin: a.duration_min,
    intensity: a.intensity,
    isPeClass: a.is_pe_class,
    stepsIncluded: a.steps_included,
    notes: a.notes,
    workoutId: a.workout_id,
  }));

  const workouts = (check(workoutsRes, "treniruotės") as Array<{ id: string; started_at: string | null; finished_at: string | null }>)
    .filter((w) => w.started_at && w.finished_at)
    .map((w) => ({ id: w.id, durationMin: Math.round((Date.parse(w.finished_at!) - Date.parse(w.started_at!)) / 60_000) }));

  const weightRow = check(weightRes, "svoris") as { weight_kg: unknown } | null;
  const weightKg = weightRow ? Number(weightRow.weight_kg) : null;
  const policy = agePolicy(profile.date_of_birth, date);
  const baseline = baselineSteps(profile.avg_daily_steps, profile.activity_level);

  const summary = summarizeActivity({
    steps,
    baselineSteps: baseline,
    weightKg: weightKg ?? 70, // only used for kcal, which is hidden without a weigh-in
    activities: activities.map((a) => ({
      id: a.id,
      type: a.type,
      durationMin: a.durationMin,
      intensity: a.intensity,
      stepsIncluded: a.stepsIncluded,
      workoutId: a.workoutId,
    })),
    workouts,
  });

  const weekActs = check(weekActsRes, "savaitės veiklos") as Array<{ duration_min: number; intensity: string }>;
  const last7 = history.slice(-7).filter((h) => h.steps !== null) as Array<{ date: string; steps: number }>;

  const energy = buildEnergyOverview({
    policy,
    weightKg,
    heightCm: profile.height_cm,
    sex: profile.sex,
    activityLevel: profile.activity_level as ActivityLevel | null,
    activity: summary,
    todayMinutes: activityMinutes(activities),
    week: {
      mvpaMinutes: activityMinutes(weekActs.map((a) => ({ durationMin: a.duration_min, intensity: a.intensity }))).mvpa,
      daysWithSteps: last7.length,
      avgSteps: last7.length ? Math.round(last7.reduce((s, h) => s + h.steps, 0) / last7.length) : null,
    },
    intakeKcal: diary.itemCount > 0 ? diary.totals.kcal : null,
  });

  return {
    date,
    steps,
    baselineSteps: baseline,
    baselineFromProfile: profile.avg_daily_steps !== null,
    activities,
    summary,
    energy,
    history,
    isMinor: policy.group !== "adult",
    age: policy.age,
    hasWeight: weightKg !== null,
  };
}
