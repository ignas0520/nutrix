import { describe, expect, it } from "vitest";
import { nutrientsForGrams, roundNutrients, sumNutrients, validatePer100g, type Per100g } from "./nutrition";
import { recipeNutrition, recipeServings } from "./recipe";
import { estimateBaseline, mifflinStJeor } from "./energy";
import { summarizeActivity, type ActivityEntry } from "./activity";
import { compareSessions, estimated1RM, formatPerformance, personalRecords } from "./workout";
import { rollingAverage } from "./body";
import { agePolicy } from "@/lib/safety/age";
import { addDays, ageOn, toVilniusDate, weekStart } from "@/lib/date";

const pastaCooked: Per100g = { kcal: 158, protein: 5.8, carbs: 31, fat: 0.9, fiber: 1.8 };
const pastaRaw: Per100g = { kcal: 371, protein: 13, carbs: 75, fat: 1.5, fiber: 3.2 };
const beef: Per100g = { kcal: 215, protein: 18.6, carbs: 0, fat: 15, fiber: 0 };

describe("food calculations", () => {
  it("scales per-100 g values to exact grams", () => {
    const n = roundNutrients(nutrientsForGrams(pastaCooked, 200));
    expect(n).toMatchObject({ kcal: 316, protein: 11.6, carbs: 62, fat: 1.8, fiber: 3.6 });
  });

  it("raw and cooked entries give different results for the same grams", () => {
    expect(nutrientsForGrams(pastaRaw, 100).kcal).not.toBe(nutrientsForGrams(pastaCooked, 100).kcal);
  });

  it("sums items and tracks unknown fiber", () => {
    const total = sumNutrients([
      nutrientsForGrams(pastaCooked, 200),
      nutrientsForGrams(beef, 150),
      nutrientsForGrams({ kcal: 50, protein: 1, carbs: 10, fat: 0, fiber: null }, 100),
    ]);
    expect(Math.round(total.kcal)).toBe(316 + 323 + 50);
    expect(total.fiberComplete).toBe(false);
  });

  it("rejects negative grams", () => {
    expect(() => nutrientsForGrams(beef, -1)).toThrow(RangeError);
  });

  it("flags implausible product data", () => {
    expect(validatePer100g(pastaCooked)).toEqual([]);
    expect(validatePer100g({ kcal: 900, protein: 10, carbs: 10, fat: 1, fiber: 0 })).toContain("kcal_macro_mismatch");
    expect(validatePer100g({ kcal: 400, protein: 60, carbs: 50, fat: 0, fiber: 0 })).toContain("macros_exceed_100g");
  });
});

describe("recipe calculations", () => {
  const recipe = recipeNutrition(
    [
      { per100: pastaRaw, grams: 400 },
      { per100: beef, grams: 500 },
    ],
    4,
    1600,
  );

  it("totals, per serving and per 100 g cooked", () => {
    expect(Math.round(recipe.total.kcal)).toBe(1484 + 1075);
    expect(Math.round(recipe.perServing.kcal)).toBe(Math.round(2559 / 4));
    expect(recipe.rawWeightG).toBe(900);
    expect(Math.round(recipe.per100gCooked!.kcal)).toBe(Math.round(2559 / 16));
  });

  it("logs fractional servings", () => {
    expect(Math.round(recipeServings(recipe, 1.5).protein)).toBe(Math.round(((52 + 93) / 4) * 1.5));
  });

  it("no per-100 g without cooked weight; servings must be positive", () => {
    expect(recipeNutrition([{ per100: beef, grams: 100 }], 1).per100gCooked).toBeNull();
    expect(() => recipeNutrition([], 0)).toThrow(RangeError);
  });
});

describe("dates (Europe/Vilnius)", () => {
  it("uses the Vilnius calendar day", () => {
    // 22:30 UTC on 28 Nov is 00:30 on 29 Nov in Vilnius (UTC+2)
    expect(toVilniusDate(new Date("2026-11-28T22:30:00Z"))).toBe("2026-11-29");
  });
  it("computes age and week start", () => {
    expect(ageOn("2009-11-30", "2026-11-29")).toBe(16);
    expect(ageOn("2008-11-29", "2026-11-29")).toBe(18);
    expect(weekStart("2026-11-29")).toBe("2026-11-23"); // Sunday -> Monday
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("age policy and energy baseline", () => {
  const today = "2026-11-29";

  it("minors never get formula targets or deficits", () => {
    const p = agePolicy("2010-05-01", today);
    expect(p).toMatchObject({ group: "minor", allowFormulaCalorieTargets: false, allowDeficitSuggestions: false });
    const est = estimateBaseline({ policy: p, weightKg: 60, heightCm: 170, sex: "male", activityLevel: "active" });
    expect(est).toMatchObject({ kind: "not_applicable", reason: "minor" });
  });

  it("unknown age is treated conservatively", () => {
    expect(agePolicy(null, today).allowDeficitSuggestions).toBe(false);
  });

  it("adults get a range, not a single number", () => {
    const p = agePolicy("1995-01-01", today);
    expect(Math.round(mifflinStJeor(80, 180, 31, "male"))).toBe(1775);
    const est = estimateBaseline({ policy: p, weightKg: 80, heightCm: 180, sex: "male", activityLevel: "moderate" });
    expect(est.kind).toBe("estimate");
    if (est.kind === "estimate") {
      expect(est.baseline.low).toBeLessThan(est.baseline.mid);
      expect(est.baseline.high).toBeGreaterThan(est.baseline.mid);
      expect(est.baseline.mid).toBe(Math.round(Math.round(1775) * 1.4));
    }
  });

  it("unspecified sex widens the range", () => {
    const p = agePolicy("1995-01-01", today);
    const a = estimateBaseline({ policy: p, weightKg: 70, heightCm: 175, sex: "unspecified", activityLevel: "light" });
    const b = estimateBaseline({ policy: p, weightKg: 70, heightCm: 175, sex: "male", activityLevel: "light" });
    if (a.kind !== "estimate" || b.kind !== "estimate") throw new Error("expected estimates");
    expect(a.baseline.high - a.baseline.low).toBeGreaterThan(b.baseline.high - b.baseline.low);
  });
});

describe("step logging and activity overlap", () => {
  const base = { baselineSteps: 6000, weightKg: 70 };
  const act = (over: Partial<ActivityEntry>): ActivityEntry => ({
    id: "a1",
    type: "walking",
    durationMin: 30,
    intensity: "moderate",
    stepsIncluded: true,
    workoutId: null,
    ...over,
  });

  it("steps below baseline add nothing", () => {
    const s = summarizeActivity({ ...base, steps: 5000, activities: [] });
    expect(s.extraSteps).toBe(0);
    expect(s.additionalKcal.mid).toBe(0);
  });

  it("only steps above baseline add energy, as a range", () => {
    const s = summarizeActivity({ ...base, steps: 12000, activities: [] });
    expect(s.extraSteps).toBe(6000);
    expect(s.additionalKcal.mid).toBe(Math.round(6000 * 0.0004 * 70));
    expect(s.additionalKcal.low).toBeLessThan(s.additionalKcal.mid);
  });

  it("logged walk whose steps are already counted is not double counted", () => {
    const withWalk = summarizeActivity({ ...base, steps: 12000, activities: [act({})] });
    const stepsOnly = summarizeActivity({ ...base, steps: 12000, activities: [] });
    expect(withWalk.stepsAfterOverlap).toBe(12000 - 30 * 110);
    // The walk is counted once (MET) and its steps are removed from step energy.
    const walkKcal = (3.5 - 1) * 70 * 0.5;
    const remainingStepKcal = (12000 - 3300 - 6000) * 0.0004 * 70;
    expect(withWalk.additionalKcal.mid).toBe(Math.round(walkKcal + remainingStepKcal));
    expect(withWalk.additionalKcal.mid).toBeLessThan(stepsOnly.additionalKcal.mid + walkKcal);
  });

  it("warns when overlap is unknown and assumes steps were included", () => {
    const s = summarizeActivity({ ...base, steps: 12000, activities: [act({ stepsIncluded: null })] });
    expect(s.warnings).toContainEqual({ code: "possible_step_overlap", activityId: "a1" });
    expect(s.stepsAfterOverlap).toBe(12000 - 3300);
  });

  it("does not subtract steps when the activity was not carried with the phone", () => {
    const s = summarizeActivity({ ...base, steps: 8000, activities: [act({ stepsIncluded: false })] });
    expect(s.stepsAfterOverlap).toBe(8000);
  });

  it("PE class counts as activity with step overlap removed", () => {
    const s = summarizeActivity({
      ...base,
      steps: 12000,
      activities: [act({ type: "pe_class", durationMin: 45, intensity: "moderate", stepsIncluded: true })],
    });
    expect(s.totalActiveMinutes).toBe(45);
    expect(s.stepsAfterOverlap).toBe(12000 - 45 * 110);
  });

  it("non-foot activities never touch the step count", () => {
    const s = summarizeActivity({ ...base, steps: 9000, activities: [act({ type: "cycling", stepsIncluded: null })] });
    expect(s.stepsAfterOverlap).toBe(9000);
    expect(s.warnings).toHaveLength(0);
  });

  it("gym workout is counted once even if logged as activity and as workout", () => {
    const gym = act({ id: "g1", type: "gym", durationMin: 60, workoutId: "w1", stepsIncluded: null });
    const dup = act({ id: "g2", type: "gym", durationMin: 60, workoutId: "w1", stepsIncluded: null });
    const s = summarizeActivity({
      ...base,
      steps: 0,
      activities: [gym, dup],
      workouts: [{ id: "w1", durationMin: 60 }],
    });
    expect(s.totalActiveMinutes).toBe(60);
    expect(s.additionalKcal.mid).toBe(Math.round((5 - 1) * 70 * 1));
    expect(s.warnings).toContainEqual({ code: "duplicate_workout_link", activityId: "g2", workoutId: "w1" });
  });

  it("unlinked workout is counted once as gym", () => {
    const s = summarizeActivity({ ...base, steps: 0, activities: [], workouts: [{ id: "w2", durationMin: 45 }] });
    expect(s.totalActiveMinutes).toBe(45);
  });
});

describe("workout records", () => {
  const sets = (w: number, reps: number[]) => reps.map((r) => ({ weightKg: w, reps: r, completed: true }));

  it("formats previous performance", () => {
    expect(formatPerformance(sets(50, [6, 6]))).toBe("50 kg × 6/6");
    expect(formatPerformance([])).toBe("—");
  });

  it("detects progress: 50×6/6 -> 50×7/6", () => {
    expect(compareSessions(sets(50, [6, 6]), sets(50, [7, 6]))).toEqual({ status: "improved", by: "reps" });
    expect(compareSessions(sets(50, [6, 6]), sets(52.5, [5, 5]))).toEqual({ status: "improved", by: "weight" });
    expect(compareSessions(sets(50, [6, 6]), sets(50, [6, 6]))).toEqual({ status: "same" });
    expect(compareSessions(sets(50, [6, 6]), sets(50, [5, 5]))).toEqual({ status: "regressed" });
    expect(compareSessions([], sets(50, [6]))).toEqual({ status: "new" });
  });

  it("ignores incomplete sets", () => {
    const cur = [...sets(50, [6]), { weightKg: 60, reps: 3, completed: false }];
    expect(formatPerformance(cur)).toBe("50 kg × 6");
  });

  it("estimated 1RM and personal records", () => {
    expect(estimated1RM(100, 1)).toBe(100);
    expect(estimated1RM(100, 15)).toBeNull();
    expect(personalRecords([...sets(50, [8]), ...sets(60, [3, 4])])).toEqual({
      heaviestKg: 60,
      bestE1RM: 68,
      mostRepsAtHeaviest: 4,
    });
  });
});

describe("body progress", () => {
  it("7-day rolling average only uses the trailing window", () => {
    const avg = rollingAverage([
      { date: "2026-11-01", weightKg: 80 },
      { date: "2026-11-05", weightKg: 79 },
      { date: "2026-11-07", weightKg: 81 },
      { date: "2026-11-10", weightKg: 78 },
    ]);
    expect(avg[2]).toMatchObject({ avgKg: 80, n: 3 });
    expect(avg[3]).toMatchObject({ avgKg: 79.33, n: 3 }); // 11-04..11-10
  });
});
