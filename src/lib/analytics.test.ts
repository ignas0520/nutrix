import { describe, expect, it } from "vitest";
import { buildDays, fallbackReportText, lastCompletedWeek, summarize, weekHighlights, weekRecap, weeklyPromptData, type RawDay } from "./analytics";

const week = (from: string, f: (i: number, date: string) => Partial<RawDay>): RawDay[] =>
  Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    return { date, ...f(i, date) };
  });

describe("daily series", () => {
  it("fills every day; unlogged days stay null, not zero", () => {
    const days = buildDays([{ date: "2026-11-24", kcal: 2000, protein: 100, fiber: 20, foodItems: 5, steps: 8000 }], "2026-11-23", "2026-11-25");
    expect(days.map((d) => d.date)).toEqual(["2026-11-23", "2026-11-24", "2026-11-25"]);
    expect(days[0]).toMatchObject({ kcal: null, steps: null, workouts: 0 });
    expect(days[1]).toMatchObject({ kcal: 2000, steps: 8000 });
  });

  it("merges several rows for one day (two workouts, food from two queries)", () => {
    const [d] = buildDays(
      [
        { date: "2026-11-24", workouts: 1, volumeKg: 3000 },
        { date: "2026-11-24", workouts: 1, volumeKg: 2000, kcal: 500, foodItems: 2 },
      ],
      "2026-11-24",
      "2026-11-24",
    );
    expect(d).toMatchObject({ workouts: 2, volumeKg: 5000, kcal: 500 });
  });
});

describe("summary", () => {
  it("averages nutrition over logged days only", () => {
    const s = summarize(buildDays([{ date: "2026-11-24", kcal: 2000, protein: 100, fiber: 20, foodItems: 5 }, { date: "2026-11-25", kcal: 1800, protein: 80, fiber: 30, foodItems: 4 }], "2026-11-23", "2026-11-29"));
    expect(s).toMatchObject({ days: 7, foodDays: 2, avgKcal: 1900, avgProtein: 90, avgFiber: 25 });
  });
  it("counts PE sessions, workouts, volume and check-in days", () => {
    const s = summarize(buildDays(week("2026-11-23", (i) => ({ peMinutes: i < 2 ? 45 : 0, mvpaMinutes: 45, workouts: i === 3 ? 1 : 0, volumeKg: i === 3 ? 4200 : 0, sleepHours: 7 + (i % 2) })), "2026-11-23", "2026-11-29"));
    expect(s).toMatchObject({ peSessions: 2, mvpaMinutes: 315, workouts: 1, volumeKg: 4200, checkinDays: 7, avgSleep: 7.4 });
  });
});

describe("weeks", () => {
  it("finds the last completed Monday–Sunday week", () => {
    expect(lastCompletedWeek("2026-11-29")).toEqual({ start: "2026-11-16", end: "2026-11-22" }); // Sunday: current week not finished
    expect(lastCompletedWeek("2026-11-30")).toEqual({ start: "2026-11-23", end: "2026-11-29" }); // Monday
  });

  it("highlights changes only with enough data (≥4 of 7 days)", () => {
    const prev = summarize(buildDays(week("2026-11-16", () => ({ sleepHours: 7, energy: 3, steps: 6000 })), "2026-11-16", "2026-11-22"));
    const cur = summarize(buildDays(week("2026-11-23", () => ({ sleepHours: 8, energy: 4, steps: 8000 })), "2026-11-23", "2026-11-29"));
    const h = weekHighlights(cur, prev).map((x) => `${x.tone}:${x.text}`);
    expect(h[0]).toMatch(/^positive:Miegojote vidutiniškai 8 val\. – 1 val\. daugiau/);
    expect(h.some((x) => x.startsWith("positive:Vidutinė energija 4/5"))).toBe(true);
    expect(h.some((x) => x.includes("8000 žingsnių") && x.includes("6000"))).toBe(true);

    // one unusual day is not enough for a sleep conclusion
    const sparse = summarize(buildDays([{ date: "2026-11-24", sleepHours: 4 }], "2026-11-23", "2026-11-29"));
    expect(weekHighlights(sparse, prev).some((x) => /miega/i.test(x.text))).toBe(false);
  });

  it("is honest about missing or sparse food logs", () => {
    const none = summarize(buildDays([], "2026-11-23", "2026-11-29"));
    expect(weekHighlights(none, null).some((x) => /neįrašytas/.test(x.text))).toBe(true);
    const few = summarize(buildDays([{ date: "2026-11-24", kcal: 2000, protein: 90, fiber: 20, foodItems: 4 }], "2026-11-23", "2026-11-29"));
    expect(weekHighlights(few, null).some((x) => /1 d\. iš 7/.test(x.text))).toBe(true);
  });

  it("prompt data and fallback text use only recorded metrics", () => {
    const cur = summarize(buildDays([], "2026-11-23", "2026-11-29"));
    const p = weeklyPromptData({ week: { start: "2026-11-23", end: "2026-11-29" }, cur, prev: null, exerciseProgress: [], weightTrendKg: null, age: 16 });
    expect(p).toContain("Vidutinis miegas: nėra duomenų");
    expect(p).toContain("PRATIMŲ PROGRESAS ŠIĄ SAVAITĘ:\n- nėra duomenų");
    expect(p).not.toContain("praėjusią sav.");
    expect(fallbackReportText([])).toMatch(/per mažai/);
    expect(fallbackReportText([{ tone: "info", text: "A" }])).toBe("## Savaitės santrauka (be AI)\n- A");
  });
});

describe("weekRecap", () => {
  const base = summarize([]);
  it("says there is not enough data instead of concluding", () => {
    const r = weekRecap({ ...base, foodDays: 2 }, null, []);
    expect(r.enoughData).toBe(false);
    expect(r.wins).toEqual([]);
    expect(r.suggestion).toMatch(/rytinę apklausą/);
  });
  it("lists wins and one gentle suggestion, never restriction", () => {
    const cur = { ...base, foodDays: 6, checkinDays: 5, avgSleep: 6.4, workouts: 2 };
    const r = weekRecap(cur, { ...base, workouts: 1 }, [{ tone: "attention", text: "Miego mažiau." }]);
    expect(r.enoughData).toBe(true);
    expect(r.wins[0]).toMatch(/6 d\./);
    expect(r.trends).toEqual(["Miego mažiau."]);
    expect(r.suggestion).toMatch(/miegoti/);
    expect(r.suggestion).not.toMatch(/mažiau valg|kalorij|atsidirb/i);
  });
});
