import "server-only";
import { requireUser } from "@/server/auth";
import { addDays } from "@/lib/date";
import { nutrientsForGrams } from "@/lib/calc/nutrition";
import { compareSessions, formatPerformance, volumeLoad, type SetRecord } from "@/lib/calc/workout";
import { buildDays, summarize, weightTrend, type DayRecord, type Highlight, type PeriodSummary, type RawDay } from "@/lib/analytics";

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function rows<T>(res: { data: unknown; error: { message: string } | null }, what: string): T[] {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return (res.data ?? []) as T[];
}

type WorkoutRow = {
  day: string;
  started_at: string | null;
  workout_exercises: Array<{ exercise_library: { name: string } | null; workout_sets: Array<{ weight_kg: unknown; reps: number | null; completed: boolean }> }>;
};

/** Raw per-day rows from every module for [from, to] (plus workouts history for progress). */
async function loadRaw(from: string, to: string, workoutHistoryFrom = from) {
  const { user, supabase } = await requireUser();
  const uid = user.id;
  const [meals, steps, acts, workouts, mornings, weights] = await Promise.all([
    supabase
      .from("meals")
      .select("eaten_on, meal_items(grams, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g)")
      .eq("user_id", uid)
      .eq("is_template", false)
      .gte("eaten_on", from)
      .lte("eaten_on", to),
    supabase.from("step_logs").select("day, steps").eq("user_id", uid).gte("day", from).lte("day", to),
    supabase.from("activity_logs").select("day, duration_min, intensity, is_pe_class").eq("user_id", uid).gte("day", from).lte("day", to),
    supabase
      .from("workouts")
      .select("day, started_at, workout_exercises(exercise_library(name), workout_sets(weight_kg, reps, completed))")
      .eq("user_id", uid)
      .eq("is_template", false)
      .not("finished_at", "is", null)
      .gte("day", workoutHistoryFrom)
      .lte("day", to)
      .order("day", { ascending: false }),
    supabase.from("morning_checkins").select("day, sleep_hours, sleep_quality, energy, soreness").eq("user_id", uid).gte("day", from).lte("day", to),
    supabase.from("body_metrics").select("measured_on, weight_kg").eq("user_id", uid).not("weight_kg", "is", null).gte("measured_on", from).lte("measured_on", to),
  ]);

  const raw: RawDay[] = [];
  for (const m of rows<{ eaten_on: string; meal_items: Array<Record<string, unknown>> }>(meals, "mityba")) {
    for (const i of m.meal_items) {
      const n = nutrientsForGrams(
        { kcal: Number(i.kcal_100g), protein: Number(i.protein_100g), carbs: Number(i.carbs_100g), fat: Number(i.fat_100g), fiber: num(i.fiber_100g) },
        Number(i.grams),
      );
      raw.push({ date: m.eaten_on, kcal: n.kcal, protein: n.protein, fiber: n.fiber, foodItems: 1 });
    }
  }
  for (const s of rows<{ day: string; steps: number }>(steps, "žingsniai")) raw.push({ date: s.day, steps: s.steps });
  for (const a of rows<{ day: string; duration_min: number; intensity: string; is_pe_class: boolean }>(acts, "veiklos")) {
    raw.push({ date: a.day, activeMinutes: a.duration_min, mvpaMinutes: a.intensity === "light" ? 0 : a.duration_min, peMinutes: a.is_pe_class ? a.duration_min : 0 });
  }
  const wRows = rows<WorkoutRow>(workouts, "treniruotės");
  const toSets = (s: WorkoutRow["workout_exercises"][number]["workout_sets"]): SetRecord[] => s.map((x) => ({ weightKg: Number(x.weight_kg ?? 0), reps: x.reps ?? 0, completed: x.completed }));
  for (const w of wRows.filter((x) => x.day >= from)) {
    raw.push({ date: w.day, workouts: 1, volumeKg: w.workout_exercises.reduce((s, we) => s + volumeLoad(toSets(we.workout_sets)), 0) });
  }
  for (const m of rows<Record<string, unknown>>(mornings, "apklausos")) {
    raw.push({ date: m.day as string, sleepHours: num(m.sleep_hours), sleepQuality: num(m.sleep_quality), energy: num(m.energy), soreness: num(m.soreness) });
  }
  // Several weigh-ins on one day → their mean
  const wByDay = new Map<string, number[]>();
  for (const w of rows<{ measured_on: string; weight_kg: unknown }>(weights, "svoris")) wByDay.set(w.measured_on, [...(wByDay.get(w.measured_on) ?? []), Number(w.weight_kg)]);
  for (const [date, ws] of wByDay) raw.push({ date, weightKg: Math.round((ws.reduce((a, b) => a + b, 0) / ws.length) * 100) / 100 });

  return { raw, workouts: wRows, toSets };
}

export interface AnalyticsData {
  from: string;
  to: string;
  days: DayRecord[];
  summary: PeriodSummary;
  previous: PeriodSummary;
  weight: Array<{ date: string; weightKg: number; avgKg: number; n: number }>;
}

/** Daily series for the last `days` days, plus the equal-length period before it for comparison. */
export async function getAnalytics(today: string, days: number): Promise<AnalyticsData> {
  const from = addDays(today, -(days - 1));
  const prevFrom = addDays(from, -days);
  const { raw } = await loadRaw(prevFrom, today);
  const all = buildDays(raw, prevFrom, today);
  const cur = all.filter((d) => d.date >= from);
  const prev = all.filter((d) => d.date < from);
  return {
    from,
    to: today,
    days: cur,
    summary: summarize(cur),
    previous: summarize(prev),
    weight: weightTrend(all).filter((p) => p.date >= from),
  };
}

export interface WeekData {
  cur: PeriodSummary;
  prev: PeriodSummary;
  exerciseProgress: string[];
  weightTrendKg: number | null;
}

/** Metrics for one Monday–Sunday week vs the week before, with per-exercise progress. */
export async function getWeekData(weekStart: string): Promise<WeekData> {
  const weekEnd = addDays(weekStart, 6);
  const prevStart = addDays(weekStart, -7);
  // Weight trend needs 6 extra days before the previous week for its 7-day average.
  const { raw, workouts, toSets } = await loadRaw(addDays(prevStart, -6), weekEnd, addDays(weekStart, -90));
  const all = buildDays(raw, addDays(prevStart, -6), weekEnd);
  const cur = summarize(all.filter((d) => d.date >= weekStart));
  const prev = summarize(all.filter((d) => d.date >= prevStart && d.date < weekStart));

  const trend = weightTrend(all);
  const endOf = (end: string) => [...trend].reverse().find((p) => p.date <= end && p.date > addDays(end, -7));
  const a = endOf(addDays(weekStart, -1));
  const b = endOf(weekEnd);
  const weightTrendKg = a && b ? Math.round((b.avgKg - a.avgKg) * 10) / 10 : null;

  // Last session this week per exercise vs its previous session before that
  const sessions = new Map<string, Array<{ day: string; sets: SetRecord[] }>>();
  for (const w of workouts) {
    for (const we of w.workout_exercises) {
      if (!we.exercise_library) continue;
      const sets = toSets(we.workout_sets);
      if (!sets.some((s) => s.completed && s.reps > 0)) continue;
      sessions.set(we.exercise_library.name, [...(sessions.get(we.exercise_library.name) ?? []), { day: w.day, sets }]);
    }
  }
  const label = { improved: "progresas", same: "be pokyčio", regressed: "mažiau nei anksčiau", new: "pirmą kartą" } as const;
  const exerciseProgress: string[] = [];
  for (const [name, list] of sessions) {
    const inWeek = list.filter((s) => s.day >= weekStart && s.day <= weekEnd);
    if (!inWeek.length) continue;
    const latest = inWeek[0]!;
    const before = list.find((s) => s.day < latest.day);
    const status = compareSessions(before?.sets ?? [], latest.sets).status;
    exerciseProgress.push(`${name}: ${before ? `${formatPerformance(before.sets)} → ` : ""}${formatPerformance(latest.sets)} (${label[status]})`);
  }
  return { cur, prev, exerciseProgress, weightTrendKg };
}

export interface WeeklyReport {
  id: string;
  weekStart: string;
  reportMd: string;
  model: string | null;
  createdAt: string;
  metrics: { cur: PeriodSummary; prev: PeriodSummary | null; highlights: Highlight[]; exerciseProgress: string[]; weightTrendKg: number | null } | null;
}

export async function listWeeklyReports(): Promise<Array<Pick<WeeklyReport, "id" | "weekStart" | "model" | "createdAt">>> {
  const { user, supabase } = await requireUser();
  const res = await supabase.from("weekly_reports").select("id, week_start, model, created_at").eq("user_id", user.id).order("week_start", { ascending: false }).limit(52);
  return rows<{ id: string; week_start: string; model: string | null; created_at: string }>(res, "ataskaitos").map((r) => ({ id: r.id, weekStart: r.week_start, model: r.model, createdAt: r.created_at }));
}

export async function getWeeklyReport(weekStart: string): Promise<WeeklyReport | null> {
  const { user, supabase } = await requireUser();
  const res = await supabase.from("weekly_reports").select("*").eq("user_id", user.id).eq("week_start", weekStart).maybeSingle();
  if (res.error) throw new Error(`Nepavyko įkelti ataskaitos: ${res.error.message}`);
  if (!res.data) return null;
  const r = res.data as Record<string, unknown>;
  return {
    id: r.id as string,
    weekStart: r.week_start as string,
    reportMd: r.report_md as string,
    model: (r.model as string | null) ?? null,
    createdAt: r.created_at as string,
    metrics: (r.metrics as WeeklyReport["metrics"]) ?? null,
  };
}
