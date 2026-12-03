import { z } from "zod";

/**
 * Optional weekly goals (Mon–Sun, Vilnius days). The user picks, edits or
 * switches off each one. Progress comes only from logged rows. A week is
 * "kept" when at least half of the enabled goals are reached — a missed day
 * or goal is never a failure, and the current week can't break the streak.
 * Past weeks are judged with the CURRENT settings (settings history isn't kept).
 */

export const weeklyGoalsSchema = z.object({
  enabled: z.boolean(),
  workouts: z.object({ on: z.boolean(), count: z.number().int().min(1).max(7) }),
  steps: z.object({ on: z.boolean(), days: z.number().int().min(1).max(7), steps: z.number().int().min(1000).max(40000) }),
  checkins: z.object({ on: z.boolean(), days: z.number().int().min(1).max(7) }),
  food: z.object({ on: z.boolean(), days: z.number().int().min(1).max(7) }),
  newTemplate: z.object({ on: z.boolean() }),
});
export type WeeklyGoals = z.infer<typeof weeklyGoalsSchema>;

export const DEFAULT_GOALS: WeeklyGoals = {
  enabled: true,
  workouts: { on: true, count: 2 },
  steps: { on: false, days: 4, steps: 7000 },
  checkins: { on: true, days: 3 },
  food: { on: true, days: 4 },
  newTemplate: { on: false },
};

/** Stored JSON → goals; anything missing or invalid falls back to the defaults. */
export function parseGoals(raw: unknown): WeeklyGoals {
  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) return DEFAULT_GOALS;
  const merged = { ...DEFAULT_GOALS, ...(raw as Record<string, unknown>) };
  const p = weeklyGoalsSchema.safeParse(merged);
  return p.success ? p.data : DEFAULT_GOALS;
}

export interface GoalDay {
  day: string;
  workouts: number;
  steps: number | null;
  checkin: boolean; // morning or evening
  food: boolean;
  /** Template ids of workouts finished that day. */
  templateIds: string[];
}

export interface GoalProgress {
  id: "workouts" | "steps" | "checkins" | "food" | "newTemplate";
  label: string;
  current: number;
  target: number;
  done: boolean;
}

const addDay = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function weekStart(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sun
  return addDay(day, dow === 0 ? -6 : 1 - dow);
}

/** Progress for the week starting `start`; `usedBefore` = template ids finished before that week. */
export function weekProgress(goals: WeeklyGoals, days: readonly GoalDay[], start: string, usedBefore: ReadonlySet<string>): GoalProgress[] {
  const end = addDay(start, 6);
  const wk = days.filter((d) => d.day >= start && d.day <= end);
  const out: GoalProgress[] = [];
  const add = (id: GoalProgress["id"], label: string, current: number, target: number) => out.push({ id, label, current: Math.min(current, target), target, done: current >= target });
  if (goals.workouts.on) add("workouts", `${goals.workouts.count} treniruotės per savaitę`, wk.reduce((s, d) => s + d.workouts, 0), goals.workouts.count);
  if (goals.steps.on)
    add("steps", `${goals.steps.days} d. po ${goals.steps.steps.toLocaleString("lt-LT")} žingsnių`, wk.filter((d) => (d.steps ?? 0) >= goals.steps.steps).length, goals.steps.days);
  if (goals.checkins.on) add("checkins", `Savijauta įrašyta ${goals.checkins.days} d.`, wk.filter((d) => d.checkin).length, goals.checkins.days);
  if (goals.food.on) add("food", `Maistas įrašytas ${goals.food.days} d.`, wk.filter((d) => d.food).length, goals.food.days);
  if (goals.newTemplate.on) {
    const tried = wk.some((d) => d.templateIds.some((t) => !usedBefore.has(t)));
    add("newTemplate", "Išbandyti naują šabloną", tried ? 1 : 0, 1);
  }
  return out;
}

export const weekKept = (p: readonly GoalProgress[]) => p.length > 0 && p.filter((g) => g.done).length >= Math.ceil(p.length / 2);

export interface WeeklyGoalsSummary {
  enabled: boolean;
  goals: WeeklyGoals;
  week: { start: string; end: string; progress: GoalProgress[]; kept: boolean };
  /** Consecutive kept weeks up to last week, plus this week once it's kept. */
  weekStreak: number;
  keptWeeks: number;
}

export function buildWeeklyGoals(goals: WeeklyGoals, days: readonly GoalDay[], today: string): WeeklyGoalsSummary {
  const start = weekStart(today);
  const firstUse = new Map<string, string>();
  for (const d of [...days].sort((a, b) => a.day.localeCompare(b.day))) for (const t of d.templateIds) if (!firstUse.has(t)) firstUse.set(t, d.day);
  const usedBefore = (ws: string) => new Set([...firstUse].filter(([, day]) => day < ws).map(([t]) => t));

  const progress = goals.enabled ? weekProgress(goals, days, start, usedBefore(start)) : [];
  const kept = weekKept(progress);
  let weekStreak = kept ? 1 : 0;
  let keptWeeks = kept ? 1 : 0;
  if (goals.enabled && progress.length) {
    const earliest = days.reduce((m, d) => (d.day < m ? d.day : m), today);
    let streakOpen = true;
    for (let ws = addDay(start, -7); ws >= weekStart(earliest); ws = addDay(ws, -7)) {
      const k = weekKept(weekProgress(goals, days, ws, usedBefore(ws)));
      if (k) keptWeeks++;
      if (streakOpen && k) weekStreak++;
      else streakOpen = false;
    }
  }
  return { enabled: goals.enabled, goals, week: { start, end: addDay(start, 6), progress, kept }, weekStreak, keptWeeks };
}
