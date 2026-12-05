import { describe, expect, it } from "vitest";
import { agePolicy } from "@/lib/safety/age";
import { proposeTargets, remainingLabel } from "./targets";

const today = "2026-12-05";
const adult = agePolicy("1998-05-01", today);
const teen = agePolicy("2010-05-01", today);

describe("proposeTargets", () => {
  const base = { weightKg: 82, heightCm: 187, sex: "male" as const, activityLevel: "moderate" as const };

  it("maintain: kcal = baseline, protein per kg, water per kg", () => {
    const t = proposeTargets({ ...base, policy: adult, goals: ["eat_healthier"] });
    // Mifflin: 10*82 + 6.25*187 - 5*28 + 5 = 1853.75 → × 1.4 ≈ 2595 → 2600
    expect(t.kcal).toBe(2600);
    expect(t.direction).toBe("maintain");
    expect(t.proteinG).toBe(100); // 1.2 g/kg → 98.4 → 100
    expect(t.waterMl).toBe(2700); // 82*33 = 2706
    expect(t.steps).toBe(8000);
    expect(t.fiberG).toBe(36);
    expect(t.missing).toEqual([]);
  });

  it("lose fat: ~15 % below baseline but never below the floor", () => {
    const t = proposeTargets({ ...base, policy: adult, goals: ["lose_fat"] });
    expect(t.direction).toBe("lose");
    expect(t.kcal).toBe(2200); // 2595 × 0.85 = 2206 → 2200 (> BMR × 1.1 ≈ 2050, > 1700)
    expect(t.proteinG).toBe(130); // 1.6 g/kg
    const small = proposeTargets({ weightKg: 48, heightCm: 155, sex: "female", activityLevel: "sedentary", policy: adult, goals: ["lose_fat"] });
    expect(small.kcal).toBeGreaterThanOrEqual(1400);
  });

  it("build muscle: ~10 % above baseline", () => {
    expect(proposeTargets({ ...base, policy: adult, goals: ["build_muscle"] }).kcal).toBe(2850);
  });

  it("under 18: no calorie target even if lose_fat slipped in", () => {
    const t = proposeTargets({ ...base, policy: teen, goals: ["lose_fat"] });
    expect(t.kcal).toBeNull();
    expect(t.direction).toBe("maintain");
    expect(t.steps).toBe(10000);
    expect(t.proteinG).toBe(80);
  });

  it("lists what's missing instead of guessing", () => {
    const t = proposeTargets({ weightKg: null, heightCm: 187, sex: "male", activityLevel: null, policy: adult, goals: [] });
    expect(t.kcal).toBeNull();
    expect(t.proteinG).toBeNull();
    expect(t.missing).toEqual(["svoris (įrašykite svėrimą)", "aktyvumo lygis (profilyje)"]);
  });
});

describe("remainingLabel", () => {
  it("shows what's left, and 'reached' (not 'over') past the target", () => {
    expect(remainingLabel(1950, 2600, "kcal")).toBe("liko 650 kcal");
    expect(remainingLabel(2700, 2600, "kcal")).toBe("orientyras pasiektas");
    expect(remainingLabel(100, null, "g")).toBeNull();
  });
});
