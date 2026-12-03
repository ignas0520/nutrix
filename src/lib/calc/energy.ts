import type { AgePolicy } from "@/lib/safety/age";

export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type Sex = "female" | "male" | "unspecified";

export interface Range {
  low: number;
  mid: number;
  high: number;
}

/**
 * Non-exercise physical activity level (everyday lifestyle WITHOUT logged
 * workouts/sports). Logged activities and steps above baseline are added
 * separately, so these are deliberately lower than classic multipliers
 * (1.375–1.9), which already include exercise. Prevents double counting.
 */
export const LIFESTYLE_PAL: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.3,
  moderate: 1.4,
  active: 1.5,
  very_active: 1.6,
};

/** Typical error of predictive BMR equations for individuals (~±10 %). */
const BMR_UNCERTAINTY = 0.1;

const r = (x: number) => Math.round(x);
const range = (mid: number, pct: number): Range => ({ low: r(mid * (1 - pct)), mid: r(mid), high: r(mid * (1 + pct)) });

/** Mifflin-St Jeor (1990). Validated for adults only. */
export function mifflinStJeor(weightKg: number, heightCm: number, ageYears: number, sex: "female" | "male"): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === "male" ? 5 : -161);
}

export type BaselineEstimate =
  | { kind: "estimate"; bmr: Range; baseline: Range; method: string; notes: string[] }
  | { kind: "not_applicable"; reason: "minor" | "age_unknown" | "missing_data"; notes: string[] };

/**
 * Baseline daily energy (BMR × lifestyle PAL) as a range. Returns
 * not_applicable for under-18s and unknown age: adult equations are not
 * validated prescriptions for growing bodies.
 */
export function estimateBaseline(input: {
  policy: AgePolicy;
  weightKg: number | null;
  heightCm: number | null;
  sex: Sex;
  activityLevel: ActivityLevel | null;
}): BaselineEstimate {
  const { policy, weightKg, heightCm, sex, activityLevel } = input;
  if (policy.group === "minor") {
    return {
      kind: "not_applicable",
      reason: "minor",
      notes: ["Augančiam organizmui suaugusiųjų formulės netaikomos kaip rekomendacija."],
    };
  }
  if (policy.group === "unknown" || policy.age === null) {
    return { kind: "not_applicable", reason: "age_unknown", notes: ["Įveskite gimimo datą profilyje."] };
  }
  if (!weightKg || !heightCm || !activityLevel) {
    return { kind: "not_applicable", reason: "missing_data", notes: ["Trūksta svorio, ūgio arba aktyvumo lygio."] };
  }
  const notes = ["Mifflin-St Jeor formulė: individuali paklaida dažnai ±10 % ar daugiau."];
  let bmr: Range;
  if (sex === "unspecified") {
    const f = mifflinStJeor(weightKg, heightCm, policy.age, "female");
    const m = mifflinStJeor(weightKg, heightCm, policy.age, "male");
    bmr = { low: r(f * (1 - BMR_UNCERTAINTY)), mid: r((f + m) / 2), high: r(m * (1 + BMR_UNCERTAINTY)) };
    notes.push("Lytis nenurodyta, todėl intervalas platesnis.");
  } else {
    bmr = range(mifflinStJeor(weightKg, heightCm, policy.age, sex), BMR_UNCERTAINTY);
  }
  const pal = LIFESTYLE_PAL[activityLevel];
  const baseline: Range = { low: r(bmr.low * pal), mid: r(bmr.mid * pal), high: r(bmr.high * pal) };
  return { kind: "estimate", bmr, baseline, method: "mifflin_st_jeor_x_lifestyle_pal", notes };
}

export function addRanges(a: Range, b: Range): Range {
  return { low: a.low + b.low, mid: a.mid + b.mid, high: a.high + b.high };
}
