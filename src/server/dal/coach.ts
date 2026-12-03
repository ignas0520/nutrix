import "server-only";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getRecipes } from "@/server/dal/nutrition";
import { addDays } from "@/lib/date";
import { agePolicy } from "@/lib/safety/age";
import { nutrientsForGrams } from "@/lib/calc/nutrition";
import { formatPerformance, personalRecords, type SetRecord } from "@/lib/calc/workout";
import { measurementSummaries, trendChange, weightSeries, type BodyEntry } from "@/lib/body-progress";
import { parseMemory, type CoachData, type MemoryItem } from "@/lib/coach";
import { ACTIVITY_LABELS } from "@/lib/validation/activity";
import { MEAL_LABELS, type MealType } from "@/lib/validation/nutrition";

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function rows<T>(res: { data: unknown; error: { message: string } | null }, what: string): T[] {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return (res.data ?? []) as T[];
}

/** Everything the coach may use, read with the user's RLS-scoped client. */
export async function getCoachData(today: string): Promise<{ data: CoachData; isMinor: boolean }> {
  const { user, supabase } = await requireUser();
  const uid = user.id;
  const { profile } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, today);

  const [prefs, goals, meals, steps, acts, workouts, body, mornings, evenings, recipes] = await Promise.all([
    supabase.from("user_preferences").select("ai_memory").eq("user_id", uid).maybeSingle(),
    supabase.from("daily_goals").select("kcal, protein_g, fiber_g, water_ml, steps").eq("user_id", uid).lte("effective_from", today).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
    supabase
      .from("meals")
      .select("eaten_on, meal_type, meal_items(food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_estimate)")
      .eq("user_id", uid)
      .eq("is_template", false)
      .gte("eaten_on", addDays(today, -6))
      .lte("eaten_on", today),
    supabase.from("step_logs").select("day, steps").eq("user_id", uid).gte("day", addDays(today, -13)).lte("day", today).order("day"),
    supabase.from("activity_logs").select("day, activity_type, custom_name, duration_min, intensity, is_pe_class").eq("user_id", uid).gte("day", addDays(today, -13)).lte("day", today).order("day"),
    supabase
      .from("workouts")
      .select("day, name, started_at, finished_at, workout_exercises(position, exercise_library(name), workout_sets(weight_kg, reps, completed))")
      .eq("user_id", uid)
      .eq("is_template", false)
      .not("finished_at", "is", null)
      .gte("day", addDays(today, -89))
      .order("day", { ascending: false }),
    supabase
      .from("body_metrics")
      .select("id, measured_on, weight_kg, body_fat_pct, waist_cm, chest_cm, arm_cm, thigh_cm, custom")
      .eq("user_id", uid)
      .gte("measured_on", addDays(today, -120))
      .lte("measured_on", today),
    supabase.from("morning_checkins").select("*").eq("user_id", uid).gte("day", addDays(today, -13)).lte("day", today).order("day", { ascending: false }),
    supabase.from("evening_checkins").select("*").eq("user_id", uid).gte("day", addDays(today, -6)).lte("day", today).order("day", { ascending: false }),
    getRecipes(),
  ]);

  // Nutrition per day + today's foods
  type ItemRow = { food_name: string; grams: unknown; kcal_100g: unknown; protein_100g: unknown; carbs_100g: unknown; fat_100g: unknown; fiber_100g: unknown; is_estimate: boolean };
  const mealRows = rows<{ eaten_on: string; meal_type: MealType; meal_items: ItemRow[] }>(meals, "mityba");
  const byDay = new Map<string, CoachData["nutritionDays"][number]>();
  const todayFoods: CoachData["todayFoods"] = [];
  for (const m of mealRows) {
    for (const i of m.meal_items) {
      const n = nutrientsForGrams(
        { kcal: Number(i.kcal_100g), protein: Number(i.protein_100g), carbs: Number(i.carbs_100g), fat: Number(i.fat_100g), fiber: num(i.fiber_100g) },
        Number(i.grams),
      );
      const d = byDay.get(m.eaten_on) ?? { date: m.eaten_on, kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, items: 0, estimates: 0 };
      d.kcal += n.kcal;
      d.protein += n.protein;
      d.carbs += n.carbs;
      d.fat += n.fat;
      d.fiber += n.fiber;
      d.items += 1;
      d.estimates += i.is_estimate ? 1 : 0;
      byDay.set(m.eaten_on, d);
      if (m.eaten_on === today) todayFoods.push({ meal: MEAL_LABELS[m.meal_type], name: i.food_name, grams: Number(i.grams), kcal: n.kcal });
    }
  }

  // Workouts (28 d list) + progression (90 d)
  type WRow = { day: string; name: string; started_at: string | null; finished_at: string | null; workout_exercises: Array<{ position: number; exercise_library: { name: string } | null; workout_sets: Array<{ weight_kg: unknown; reps: number | null; completed: boolean }> }> };
  const wRows = rows<WRow>(workouts, "treniruotės");
  const toSets = (s: WRow["workout_exercises"][number]["workout_sets"]): SetRecord[] => s.map((x) => ({ weightKg: Number(x.weight_kg ?? 0), reps: x.reps ?? 0, completed: x.completed }));
  const perExercise = new Map<string, Array<{ date: string; sets: SetRecord[] }>>();
  for (const w of wRows) {
    for (const we of w.workout_exercises) {
      if (!we.exercise_library) continue;
      const sets = toSets(we.workout_sets);
      if (!sets.some((s) => s.completed && s.reps > 0)) continue;
      const list = perExercise.get(we.exercise_library.name) ?? [];
      list.push({ date: w.day, sets });
      perExercise.set(we.exercise_library.name, list);
    }
  }
  const progression = [...perExercise.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 8)
    .map(([exercise, sessions]) => {
      const pr = personalRecords(sessions.flatMap((s) => s.sets));
      return {
        exercise,
        sessions: sessions.slice(0, 4).map((s) => ({ date: s.date, performance: formatPerformance(s.sets) })),
        bestE1rmKg: pr.bestE1RM,
        heaviestKg: pr.heaviestKg,
      };
    });

  // Body
  const bodyRows = rows<Record<string, unknown>>(body, "kūnas");
  const entries: BodyEntry[] = bodyRows.map((r) => ({
    id: r.id as string,
    date: r.measured_on as string,
    weightKg: num(r.weight_kg),
    bodyFatPct: num(r.body_fat_pct),
    waistCm: num(r.waist_cm),
    chestCm: num(r.chest_cm),
    armCm: num(r.arm_cm),
    thighCm: num(r.thigh_cm),
    custom: Object.fromEntries(Object.entries((r.custom as Record<string, unknown>) ?? {}).filter(([, v]) => typeof v === "number")) as Record<string, number>,
    notes: null,
    photoPath: null,
  }));
  const all = weightSeries(entries, "all", today);
  const last = all.at(-1);
  const recent = last && last.date >= addDays(today, -6);
  const t30 = trendChange(weightSeries(entries, "30", today));
  const t90 = trendChange(weightSeries(entries, "90", today));

  const memory = parseMemory((prefs.data as { ai_memory?: unknown } | null)?.ai_memory);
  const g = goals.data as Record<string, unknown> | null;

  const data: CoachData = {
    today,
    profile: {
      name: profile.display_name,
      age: policy.age,
      sex: profile.sex,
      heightCm: profile.height_cm,
      activityLevel: profile.activity_level,
      workoutsPerWeek: profile.workouts_per_week,
      avgDailySteps: profile.avg_daily_steps,
      goals: profile.goals,
      diet: profile.dietary_preferences,
      allergies: profile.allergies,
    },
    memory,
    goals: g
      ? { kcal: num(g.kcal), proteinG: num(g.protein_g), fiberG: num(g.fiber_g), waterMl: num(g.water_ml), steps: num(g.steps) }
      : null,
    nutritionDays: [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date)),
    todayFoods,
    steps: rows<{ day: string; steps: number }>(steps, "žingsniai").map((s) => ({ date: s.day, steps: s.steps })),
    activities: rows<{ day: string; activity_type: string; custom_name: string | null; duration_min: number; intensity: string; is_pe_class: boolean }>(acts, "veiklos").map((a) => ({
      date: a.day,
      type: a.custom_name ?? ACTIVITY_LABELS[a.activity_type as keyof typeof ACTIVITY_LABELS] ?? a.activity_type,
      minutes: a.duration_min,
      intensity: a.intensity,
      isPe: a.is_pe_class,
    })),
    workouts: wRows
      .filter((w) => w.day >= addDays(today, -27))
      .map((w) => ({
        date: w.day,
        name: w.name,
        minutes: w.started_at && w.finished_at ? Math.round((Date.parse(w.finished_at) - Date.parse(w.started_at)) / 60_000) : null,
        exercises: [...w.workout_exercises]
          .sort((a, b) => a.position - b.position)
          .flatMap((we) => (we.exercise_library ? [{ name: we.exercise_library.name, performance: formatPerformance(toSets(we.workout_sets)) }] : [])),
      })),
    progression,
    body: {
      avg7Kg: recent && last ? last.avgKg : null,
      change30Kg: t30 && t30.days >= 7 ? t30.kg : null,
      change90Kg: t90 && t90.days >= 21 ? t90.kg : null,
      weighIns30: weightSeries(entries, "30", today).length,
      latestMeasurements: measurementSummaries(entries, "all", today).map((m) => ({ label: m.label, value: m.latest, unit: m.unit, date: m.latestDate })),
    },
    mornings: rows<Record<string, unknown>>(mornings, "rytinės apklausos").map((m) => ({
      date: m.day as string,
      sleepHours: num(m.sleep_hours),
      sleepQuality: num(m.sleep_quality),
      energy: num(m.energy),
      soreness: num(m.soreness),
      pain: (m.pain_notes as string | null) ?? null,
      planned: (m.planned_workout as string | null) ?? null,
      mood: (m.mood as string | null) ?? null,
    })),
    evenings: rows<Record<string, unknown>>(evenings, "vakarinės apklausos").map((e) => ({
      date: e.day as string,
      workoutDone: (e.workout_done as boolean | null) ?? null,
      energy: num(e.energy),
      nutrition: num(e.nutrition_rating),
      wentWell: (e.went_well as string | null) ?? null,
      improve: (e.improve_tomorrow as string | null) ?? null,
    })),
    recipes: recipes.map((r) => ({ name: r.name, kcalPerServing: r.nutrition.perServing.kcal })),
  };
  return { data, isMinor: policy.group !== "adult" };
}

/* ───────────── conversations ───────────── */

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const { user, supabase } = await requireUser();
  const res = await supabase.from("ai_conversations").select("id, title, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(50);
  return rows<{ id: string; title: string | null; updated_at: string }>(res, "pokalbiai").map((c) => ({ id: c.id, title: c.title ?? "Pokalbis", updatedAt: c.updated_at }));
}

export async function getConversationMessages(conversationId: string, limit = 200): Promise<ChatMessage[]> {
  const { user, supabase } = await requireUser();
  const res = await supabase
    .from("ai_messages")
    .select("id, role, content, created_at")
    .eq("user_id", user.id)
    .eq("conversation_id", conversationId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: true })
    .limit(limit);
  return rows<{ id: string; role: "user" | "assistant"; content: string; created_at: string }>(res, "žinutės").map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    createdAt: m.created_at,
  }));
}

export async function getMemory(): Promise<MemoryItem[]> {
  const { user, supabase } = await requireUser();
  const res = await supabase.from("user_preferences").select("ai_memory").eq("user_id", user.id).maybeSingle();
  return parseMemory((res.data as { ai_memory?: unknown } | null)?.ai_memory);
}
