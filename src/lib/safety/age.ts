import { ageOn } from "@/lib/date";

export type AgeGroup = "unknown" | "minor" | "adult";

export interface AgePolicy {
  group: AgeGroup;
  age: number | null;
  /** May the app show calorie targets derived from formulas? */
  allowFormulaCalorieTargets: boolean;
  /** May the app suggest an energy deficit for weight loss? */
  allowDeficitSuggestions: boolean;
  /** Always false: targets are guidance, never hard daily limits. */
  treatTargetsAsLimits: false;
}

/**
 * Central age policy. Under 18 (or unknown age) the app supports adequate
 * nutrition and never prescribes deficits, limits, or formula-based targets.
 */
export function agePolicy(dateOfBirth: string | null | undefined, today: string): AgePolicy {
  if (!dateOfBirth) {
    return { group: "unknown", age: null, allowFormulaCalorieTargets: false, allowDeficitSuggestions: false, treatTargetsAsLimits: false };
  }
  const age = ageOn(dateOfBirth, today);
  const adult = age >= 18;
  return {
    group: adult ? "adult" : "minor",
    age,
    allowFormulaCalorieTargets: adult,
    allowDeficitSuggestions: adult,
    treatTargetsAsLimits: false,
  };
}
