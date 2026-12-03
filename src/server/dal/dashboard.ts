import "server-only";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { addDays } from "@/lib/date";
import { agePolicy } from "@/lib/safety/age";
import { buildDashboardSummary, type DashboardInput, type DashboardSummary, type MealType } from "@/lib/dashboard";
import type { Intensity } from "@/lib/calc/activity";

const n = (v: unknown): number => Number(v);
const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return res.data as T;
}

/** Everything the dashboard shows for `today`, read with the user's RLS-scoped client. */
export async function getDashboard(today: string): Promise<{ summary: DashboardSummary; displayName: string | null; isMinor: boolean }> {
  const { user, supabase } = await requireUser();
  const { profile } = await getProfile();
  const uid = user.id;

  const [meals, water, steps, activities, workouts, weights, morning, evening, goals, prefs] = await Promise.all([
    supabase
      .from("meals")
      .select("meal_type, meal_items(grams, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_estimate)")
      .eq("user_id", uid)
      .eq("eaten_on", today)
      .eq("is_template", false),
    supabase.from("water_logs").select("ml").eq("user_id", uid).eq("day", today),
    supabase.from("step_logs").select("steps").eq("user_id", uid).eq("day", today).maybeSingle(),
    supabase
      .from("activity_logs")
      .select("id, activity_type, custom_name, duration_min, intensity, is_pe_class, steps_included, workout_id")
      .eq("user_id", uid)
      .eq("day", today)
      .order("created_at"),
    supabase
      .from("workouts")
      .select("id, name, started_at, finished_at")
      .eq("user_id", uid)
      .eq("day", today)
      .eq("is_template", false),
    supabase
      .from("body_metrics")
      .select("measured_on, weight_kg")
      .eq("user_id", uid)
      .gte("measured_on", addDays(today, -30))
      .not("weight_kg", "is", null)
      .order("measured_on"),
    supabase
      .from("morning_checkins")
      .select("sleep_hours, sleep_quality, energy, soreness, pain_notes, planned_workout")
      .eq("user_id", uid)
      .eq("day", today)
      .maybeSingle(),
    supabase.from("evening_checkins").select("id").eq("user_id", uid).eq("day", today).maybeSingle(),
    supabase
      .from("daily_goals")
      .select("kcal, protein_g, fiber_g, water_ml, steps")
      .eq("user_id", uid)
      .lte("effective_from", today)
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("user_preferences").select("water_goal_ml").eq("user_id", uid).maybeSingle(),
  ]);

  type MealRow = {
    meal_type: MealType;
    meal_items: Array<{
      grams: unknown;
      kcal_100g: unknown;
      protein_100g: unknown;
      carbs_100g: unknown;
      fat_100g: unknown;
      fiber_100g: unknown;
      is_estimate: boolean;
    }>;
  };
  const mealRows = must(meals, "valgiai") as MealRow[];
  const goalRow = must(goals, "tikslai") as Record<string, unknown> | null;
  const prefRow = must(prefs, "nustatymai") as { water_goal_ml: number | null } | null;
  const morningRow = must(morning, "rytinė apklausa") as Record<string, unknown> | null;

  const input: DashboardInput = {
    today,
    policy: agePolicy(profile.date_of_birth, today),
    profile: { avgDailySteps: profile.avg_daily_steps, activityLevel: profile.activity_level },
    mealItems: mealRows.flatMap((m) =>
      m.meal_items.map((i) => ({
        mealType: m.meal_type,
        grams: n(i.grams),
        kcal100: n(i.kcal_100g),
        protein100: n(i.protein_100g),
        carbs100: n(i.carbs_100g),
        fat100: n(i.fat_100g),
        fiber100: nn(i.fiber_100g),
        isEstimate: i.is_estimate,
      })),
    ),
    waterMl: (must(water, "vanduo") as Array<{ ml: number }>).map((w) => w.ml),
    steps: (must(steps, "žingsniai") as { steps: number } | null)?.steps ?? null,
    activities: (
      must(activities, "aktyvumas") as Array<{
        id: string;
        activity_type: string;
        custom_name: string | null;
        duration_min: number;
        intensity: Intensity;
        is_pe_class: boolean;
        steps_included: boolean | null;
        workout_id: string | null;
      }>
    ).map((a) => ({
      id: a.id,
      type: a.activity_type,
      customName: a.custom_name,
      durationMin: a.duration_min,
      intensity: a.intensity,
      isPeClass: a.is_pe_class,
      stepsIncluded: a.steps_included,
      workoutId: a.workout_id,
    })),
    workouts: (
      must(workouts, "treniruotės") as Array<{ id: string; name: string; started_at: string | null; finished_at: string | null }>
    ).map((w) => ({ id: w.id, name: w.name, startedAt: w.started_at, finishedAt: w.finished_at })),
    weights: (must(weights, "svoris") as Array<{ measured_on: string; weight_kg: unknown }>).map((w) => ({
      date: w.measured_on,
      weightKg: n(w.weight_kg),
    })),
    morning: morningRow
      ? {
          sleepHours: nn(morningRow.sleep_hours),
          sleepQuality: nn(morningRow.sleep_quality),
          energy: nn(morningRow.energy),
          soreness: nn(morningRow.soreness),
          painNotes: (morningRow.pain_notes as string | null) ?? null,
          plannedWorkout: (morningRow.planned_workout as string | null) ?? null,
        }
      : null,
    eveningDone: must(evening, "vakarinė apklausa") !== null,
    goals: {
      kcal: nn(goalRow?.kcal),
      proteinG: nn(goalRow?.protein_g),
      fiberG: nn(goalRow?.fiber_g),
      waterMl: nn(goalRow?.water_ml) ?? prefRow?.water_goal_ml ?? null,
      steps: nn(goalRow?.steps),
    },
  };

  const policy = input.policy;
  return {
    summary: buildDashboardSummary(input),
    displayName: profile.display_name,
    isMinor: policy.group !== "adult",
  };
}
