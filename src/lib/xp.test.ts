import { describe, expect, it } from "vitest";
import { buildXpSummary, dayXp, emptyDay, levelInfo, levelStart, streaks, type DayActivity } from "./xp";

const day = (d: string, p: Partial<DayActivity> = {}): DayActivity => ({ ...emptyDay(d), ...p });

describe("dayXp", () => {
  it("is zero for an empty day", () => {
    expect(dayXp(day("2026-12-01"), { isMinor: false })).toBe(0);
  });
  it("counts each category once and caps meals and workouts", () => {
    expect(dayXp(day("d", { meals: 1 }), { isMinor: false })).toBe(10);
    expect(dayXp(day("d", { meals: 4 }), { isMinor: false })).toBe(25);
    expect(dayXp(day("d", { meals: 9 }), { isMinor: false })).toBe(25);
    expect(dayXp(day("d", { workouts: 5 }), { isMinor: false })).toBe(60);
  });
  it("adds the full-day bonus only with meals, water and movement", () => {
    const full = day("d", { meals: 3, water: true, steps: true });
    expect(dayXp(full, { isMinor: false })).toBe(20 + 5 + 5 + 15);
    expect(dayXp({ ...full, steps: false }, { isMinor: false })).toBe(25);
  });
  it("gives minors no weigh-in XP", () => {
    expect(dayXp(day("d", { weighIn: true }), { isMinor: false })).toBe(5);
    expect(dayXp(day("d", { weighIn: true }), { isMinor: true })).toBe(0);
  });
});

describe("levels", () => {
  it("uses a gently rising curve", () => {
    expect(levelStart(1)).toBe(0);
    expect(levelStart(2)).toBe(100);
    expect(levelStart(3)).toBe(225);
    expect(levelInfo(0)).toMatchObject({ level: 1, intoLevel: 0, forNext: 100, title: "Naujokas" });
    expect(levelInfo(230)).toMatchObject({ level: 3, intoLevel: 5, forNext: 150, title: "Pradedantysis" });
  });
});

describe("streaks", () => {
  it("counts back from today, or from yesterday if today is empty", () => {
    const s = new Set(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(streaks(s, "2026-12-02")).toEqual({ current: 4, best: 4, activeToday: true });
    expect(streaks(s, "2026-12-03")).toMatchObject({ current: 4, activeToday: false });
    expect(streaks(s, "2026-12-04").current).toBe(0);
  });
  it("remembers the best run", () => {
    const s = new Set(["2026-11-01", "2026-11-02", "2026-11-03", "2026-12-03"]);
    expect(streaks(s, "2026-12-03")).toEqual({ current: 1, best: 3, activeToday: true });
  });
});

describe("buildXpSummary", () => {
  it("adds up XP, quests and badges from logged days", () => {
    const days = [
      day("2026-12-01", { meals: 3, water: true, steps: true, workouts: 1 }),
      day("2026-12-02", { meals: 1 }),
      day("2026-12-03", { meals: 2, water: true, morning: true }),
    ];
    const s = buildXpSummary(days, { today: "2026-12-03", isMinor: false, scannedFoods: 0 });
    expect(s.level.totalXp).toBe(75 + 10 + 30);
    expect(s.todayXp).toBe(30);
    expect(s.streak.current).toBe(3);
    expect(s.quests.find((q) => q.id === "meals")).toMatchObject({ progress: 2, done: false });
    expect(s.quests.find((q) => q.id === "water")?.done).toBe(true);
    expect(s.badges.find((b) => b.id === "workout1")?.unlocked).toBe(true);
    expect(s.badges.find((b) => b.id === "streak3")?.unlocked).toBe(true);
    expect(s.week).toHaveLength(7);
    expect(s.week.at(-1)).toEqual({ day: "2026-12-03", xp: 30 });
  });
});
