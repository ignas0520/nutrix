import { describe, expect, it } from "vitest";
import { buildDashboardSummary, type DashboardInput } from "./dashboard";
import { agePolicy } from "@/lib/safety/age";
import { baselineSteps } from "@/lib/calc/activity";

const today = "2026-11-29";
const empty = (over: Partial<DashboardInput> = {}): DashboardInput => ({
  today,
  policy: agePolicy("1995-01-01", today),
  profile: { avgDailySteps: 6000, activityLevel: "light" },
  mealItems: [],
  waterMl: [],
  steps: null,
  activities: [],
  workouts: [],
  weights: [],
  morning: null,
  eveningDone: false,
  goals: null,
  ...over,
});

describe("dashboard summary", () => {
  it("empty day stays empty — no invented numbers", () => {
    const s = buildDashboardSummary(empty());
    expect(s.nutrition.itemCount).toBe(0);
    expect(s.nutrition.totals.kcal).toBe(0);
    expect(s.steps.value).toBeNull();
    expect(s.water.targetMl).toBeNull();
    expect(s.weight.latestKg).toBeNull();
    expect(s.activity.additionalKcal).toBeNull();
    expect(s.workout.status).toBe("none");
    expect(s.checkins).toEqual({ morningDone: false, eveningDone: false });
  });

  it("totals food by meal from snapshot values", () => {
    const s = buildDashboardSummary(
      empty({
        mealItems: [
          { mealType: "breakfast", grams: 80, kcal100: 379, protein100: 13.2, carbs100: 67.7, fat100: 6.5, fiber100: 10.1, isEstimate: false },
          { mealType: "lunch", grams: 200, kcal100: 158, protein100: 5.8, carbs100: 31, fat100: 0.9, fiber100: null, isEstimate: true },
        ],
      }),
    );
    expect(s.nutrition.byMeal).toEqual({ breakfast: 303, lunch: 316, dinner: 0, snack: 0 });
    expect(s.nutrition.totals.kcal).toBe(619);
    expect(s.nutrition.totals.fiberComplete).toBe(false);
    expect(s.nutrition.hasEstimates).toBe(true);
  });

  it("minors never get a kcal reference or exercise-calorie numbers", () => {
    const s = buildDashboardSummary(
      empty({
        policy: agePolicy("2010-03-01", today),
        goals: { kcal: 2400, proteinG: 90, fiberG: 25, waterMl: 2000, steps: 10000 },
        steps: 14000,
        weights: [{ date: today, weightKg: 58 }],
        activities: [
          { id: "a", type: "pe_class", customName: null, durationMin: 45, intensity: "moderate", isPeClass: true, stepsIncluded: true, workoutId: null },
        ],
      }),
    );
    expect(s.nutrition.kcalTarget).toBeNull();
    expect(s.nutrition.proteinTarget).toBe(90);
    expect(s.activity.additionalKcal).toBeNull();
    expect(s.activity.minutes).toBe(45);
    expect(s.activity.entries[0]?.label).toBe("Kūno kultūros pamoka");
  });

  it("adults with weight see an activity estimate range", () => {
    const s = buildDashboardSummary(
      empty({ steps: 12000, weights: [{ date: today, weightKg: 70 }], goals: { kcal: 2500, proteinG: null, fiberG: null, waterMl: null, steps: null } }),
    );
    expect(s.nutrition.kcalTarget).toBe(2500);
    expect(s.activity.additionalKcal).not.toBeNull();
    expect(s.activity.additionalKcal!.low).toBeLessThan(s.activity.additionalKcal!.high);
  });

  it("adults without any weigh-in get no kcal estimate", () => {
    expect(buildDashboardSummary(empty({ steps: 12000 })).activity.additionalKcal).toBeNull();
  });

  it("water sums entries", () => {
    const s = buildDashboardSummary(empty({ waterMl: [250, 500, 330] }));
    expect(s.water).toEqual({ totalMl: 1080, entries: 3, targetMl: null });
  });

  it("weight: 7-day average only when the latest weigh-in is recent", () => {
    const s = buildDashboardSummary(
      empty({
        weights: [
          { date: "2026-11-24", weightKg: 70.4 },
          { date: "2026-11-27", weightKg: 70.0 },
          { date: "2026-11-29", weightKg: 69.8 },
        ],
      }),
    );
    expect(s.weight).toMatchObject({ latestKg: 69.8, latestDate: "2026-11-29", avg7Kg: 70.07, avgCount: 3 });
    const old = buildDashboardSummary(empty({ weights: [{ date: "2026-11-01", weightKg: 72 }] }));
    expect(old.weight).toMatchObject({ latestKg: 72, avg7Kg: null });
  });

  it("workout status", () => {
    const w = (startedAt: string | null, finishedAt: string | null) => ({ id: "w", name: "Krūtinė", startedAt, finishedAt });
    expect(buildDashboardSummary(empty({ workouts: [w("2026-11-29T15:00:00Z", null)] })).workout.status).toBe("in_progress");
    expect(buildDashboardSummary(empty({ workouts: [w("2026-11-29T15:00:00Z", "2026-11-29T16:00:00Z")] })).workout).toEqual({
      status: "done",
      name: "Krūtinė",
    });
  });

  it("flags possible step overlap", () => {
    const s = buildDashboardSummary(
      empty({
        steps: 9000,
        activities: [{ id: "a", type: "walking", customName: null, durationMin: 30, intensity: "light", isPeClass: false, stepsIncluded: null, workoutId: null }],
      }),
    );
    expect(s.activity.overlapWarning).toBe(true);
  });
});

describe("baseline steps", () => {
  it("prefers the user's own average, else a lifestyle default", () => {
    expect(baselineSteps(7500, "sedentary")).toBe(7500);
    expect(baselineSteps(null, "active")).toBe(10000);
    expect(baselineSteps(null, null)).toBe(6000);
  });
});
