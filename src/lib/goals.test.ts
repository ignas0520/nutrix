import { describe, expect, it } from "vitest";
import { DEFAULT_GOALS, buildWeeklyGoals, parseGoals, weekStart, type GoalDay, type WeeklyGoals } from "./goals";

const d = (day: string, p: Partial<GoalDay> = {}): GoalDay => ({ day, workouts: 0, steps: null, checkin: false, food: false, templateIds: [], ...p });
const goals: WeeklyGoals = { ...DEFAULT_GOALS, workouts: { on: true, count: 2 }, checkins: { on: true, days: 2 }, food: { on: false, days: 4 } };

describe("weekStart", () => {
  it("returns Monday", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30"); // Thursday
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
  });
});

describe("parseGoals", () => {
  it("falls back to defaults for empty or invalid data", () => {
    expect(parseGoals({})).toEqual(DEFAULT_GOALS);
    expect(parseGoals(null)).toEqual(DEFAULT_GOALS);
    expect(parseGoals({ workouts: { on: true, count: 99 } })).toEqual(DEFAULT_GOALS);
    expect(parseGoals({ enabled: false }).enabled).toBe(false);
  });
});

describe("buildWeeklyGoals", () => {
  it("tracks this week's progress", () => {
    const s = buildWeeklyGoals(goals, [d("2026-12-01", { workouts: 1, checkin: true })], "2026-12-03");
    expect(s.week.progress.map((p) => [p.id, p.current, p.done])).toEqual([
      ["workouts", 1, false],
      ["checkins", 1, false],
    ]);
    expect(s.week.kept).toBe(false);
  });

  it("keeps a week with half of the goals and does not break the streak during the current week", () => {
    const days = [
      d("2026-11-17", { workouts: 2 }), // week of 16 Nov: 1 of 2 goals → kept
      d("2026-11-24", { checkin: true }),
      d("2026-11-25", { checkin: true }), // week of 23 Nov: kept
    ];
    const s = buildWeeklyGoals(goals, days, "2026-12-02"); // current week empty so far
    expect(s.week.kept).toBe(false);
    expect(s.weekStreak).toBe(2);
    expect(s.keptWeeks).toBe(2);
  });

  it("counts a new template only the first week it is used", () => {
    const g = { ...goals, newTemplate: { on: true } };
    const before = buildWeeklyGoals(g, [d("2026-11-20", { templateIds: ["t1"] }), d("2026-12-01", { templateIds: ["t1"] })], "2026-12-03");
    expect(before.week.progress.find((p) => p.id === "newTemplate")?.done).toBe(false);
    const fresh = buildWeeklyGoals(g, [d("2026-12-01", { templateIds: ["t2"] })], "2026-12-03");
    expect(fresh.week.progress.find((p) => p.id === "newTemplate")?.done).toBe(true);
  });

  it("shows nothing when goals are switched off", () => {
    const s = buildWeeklyGoals({ ...goals, enabled: false }, [d("2026-12-01", { workouts: 3 })], "2026-12-03");
    expect(s.week.progress).toEqual([]);
    expect(s.weekStreak).toBe(0);
  });
});
