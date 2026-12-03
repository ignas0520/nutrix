import "server-only";
import { cache } from "react";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { agePolicy } from "@/lib/safety/age";
import { buildXpSummary, emptyDay, type DayActivity, type XpSummary } from "@/lib/xp";
import { buildWeeklyGoals, parseGoals, type GoalDay, type WeeklyGoalsSummary } from "@/lib/goals";
import { parseReminders, type ReminderSettings } from "@/lib/reminders";

export type ProgressSummary = XpSummary & { weekly: WeeklyGoalsSummary };

/** The user's goal + reminder settings (defaults when never saved). */
export const getUserSettings = cache(async () => {
  const { user, supabase } = await requireUser();
  const { data } = await supabase.from("user_preferences").select("weekly_goals, reminders").eq("user_id", user.id).maybeSingle();
  return { goals: parseGoals(data?.weekly_goals), reminders: parseReminders(data?.reminders) as ReminderSettings };
});

const PAGE = 1000; // PostgREST max rows per request
const MAX_PAGES = 20;

/** Fetch every row of a query, 1000 at a time (water logs can exceed one page). */
async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let p = 0; p < MAX_PAGES; p++) {
    const { data, error } = await query(p * PAGE, p * PAGE + PAGE - 1);
    if (error) throw new Error(`Nepavyko įkelti XP duomenų (${error.message})`);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/** XP summary for the signed-in user, built from all their logged days. Cached per request. */
export const getXpSummary = cache(async (today: string): Promise<ProgressSummary> => {
  const { user, supabase } = await requireUser();
  const { profile } = await getProfile();
  const uid = user.id;

  const [meals, water, steps, activities, workouts, weights, mornings, evenings, scanned] = await Promise.all([
    all<{ eaten_on: string; meal_type: string; meal_items: Array<{ id: string }> }>((a, b) =>
      supabase.from("meals").select("eaten_on, meal_type, meal_items(id)").eq("user_id", uid).eq("is_template", false).order("eaten_on").range(a, b),
    ),
    all<{ day: string }>((a, b) => supabase.from("water_logs").select("day").eq("user_id", uid).order("day").range(a, b)),
    all<{ day: string; steps: number }>((a, b) => supabase.from("step_logs").select("day, steps").eq("user_id", uid).gt("steps", 0).order("day").range(a, b)),
    all<{ day: string }>((a, b) => supabase.from("activity_logs").select("day").eq("user_id", uid).order("day").range(a, b)),
    all<{ day: string | null; started_at: string | null; template_id: string | null }>((a, b) =>
      supabase.from("workouts").select("day, started_at, template_id").eq("user_id", uid).eq("is_template", false).not("finished_at", "is", null).order("started_at").range(a, b),
    ),
    all<{ measured_on: string }>((a, b) => supabase.from("body_metrics").select("measured_on").eq("user_id", uid).not("weight_kg", "is", null).order("measured_on").range(a, b)),
    all<{ day: string }>((a, b) => supabase.from("morning_checkins").select("day").eq("user_id", uid).order("day").range(a, b)),
    all<{ day: string }>((a, b) => supabase.from("evening_checkins").select("day").eq("user_id", uid).order("day").range(a, b)),
    supabase.from("foods").select("id", { count: "exact", head: true }).eq("user_id", uid).not("barcode", "is", null),
  ]);

  const days = new Map<string, DayActivity>();
  const get = (d: string) => {
    let x = days.get(d);
    if (!x) days.set(d, (x = emptyDay(d)));
    return x;
  };
  // Days after "today" (shouldn't exist) never count.
  const ok = (d: string | null | undefined): d is string => !!d && d <= today;

  const mealTypes = new Map<string, Set<string>>();
  for (const m of meals) {
    if (!ok(m.eaten_on) || m.meal_items.length === 0) continue;
    const set = mealTypes.get(m.eaten_on) ?? new Set();
    set.add(m.meal_type);
    mealTypes.set(m.eaten_on, set);
  }
  for (const [d, set] of mealTypes) get(d).meals = set.size;
  for (const r of water) if (ok(r.day)) get(r.day).water = true;
  for (const r of steps) if (ok(r.day)) get(r.day).steps = true;
  for (const r of activities) if (ok(r.day)) get(r.day).activity = true;
  for (const w of workouts) {
    const d = w.day ?? w.started_at?.slice(0, 10);
    if (ok(d)) get(d).workouts++;
  }
  for (const r of weights) if (ok(r.measured_on)) get(r.measured_on).weighIn = true;
  for (const r of mornings) if (ok(r.day)) get(r.day).morning = true;
  for (const r of evenings) if (ok(r.day)) get(r.day).evening = true;

  // Weekly goals use the same rows (steps need the count, workouts the template).
  const gdays = new Map<string, GoalDay>();
  const g = (d: string) => {
    let x = gdays.get(d);
    if (!x) gdays.set(d, (x = { day: d, workouts: 0, steps: null, checkin: false, food: false, templateIds: [] }));
    return x;
  };
  for (const d of days.values()) {
    const x = g(d.day);
    x.workouts = d.workouts;
    x.checkin = d.morning || d.evening;
    x.food = d.meals > 0;
  }
  for (const r of steps) if (ok(r.day)) g(r.day).steps = Number(r.steps);
  for (const w of workouts) {
    const d = w.day ?? w.started_at?.slice(0, 10);
    if (ok(d) && w.template_id) g(d).templateIds.push(w.template_id);
  }
  const { goals } = await getUserSettings();
  const weekly = buildWeeklyGoals(goals, [...gdays.values()], today);

  const policy = agePolicy(profile.date_of_birth, today);
  const xp = buildXpSummary([...days.values()], { today, isMinor: policy.group !== "adult", scannedFoods: scanned.count ?? 0, keptWeeks: weekly.keptWeeks });
  return { ...xp, weekly };
});
