export interface Per100g {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
}

export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Sum of known fiber values; see fiberComplete. */
  fiber: number;
  /** False if any item had unknown fiber, so the total is a lower bound. */
  fiberComplete: boolean;
}

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, fiberComplete: true };

/** Nutrients for an exact gram amount of a food given its per-100 g values. */
export function nutrientsForGrams(per100: Per100g, grams: number): Nutrients {
  if (!Number.isFinite(grams) || grams < 0) throw new RangeError("grams must be a non-negative number");
  const f = grams / 100;
  return {
    kcal: per100.kcal * f,
    protein: per100.protein * f,
    carbs: per100.carbs * f,
    fat: per100.fat * f,
    fiber: (per100.fiber ?? 0) * f,
    fiberComplete: per100.fiber !== null,
  };
}

export function sumNutrients(list: readonly Nutrients[]): Nutrients {
  return list.reduce<Nutrients>(
    (acc, n) => ({
      kcal: acc.kcal + n.kcal,
      protein: acc.protein + n.protein,
      carbs: acc.carbs + n.carbs,
      fat: acc.fat + n.fat,
      fiber: acc.fiber + n.fiber,
      fiberComplete: acc.fiberComplete && n.fiberComplete,
    }),
    ZERO,
  );
}

export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  return {
    kcal: n.kcal * factor,
    protein: n.protein * factor,
    carbs: n.carbs * factor,
    fat: n.fat * factor,
    fiber: n.fiber * factor,
    fiberComplete: n.fiberComplete,
  };
}

/** Display rounding: kcal to whole numbers, macros to 1 decimal. */
export function roundNutrients(n: Nutrients): Nutrients {
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return { kcal: Math.round(n.kcal), protein: r1(n.protein), carbs: r1(n.carbs), fat: r1(n.fat), fiber: r1(n.fiber), fiberComplete: n.fiberComplete };
}

/**
 * Sanity check for per-100 g data (e.g. from Open Food Facts): macros cannot
 * exceed 100 g, and kcal should roughly match 4/4/9 Atwater factors.
 * Returns human-readable issue codes; empty array = plausible.
 */
export function validatePer100g(p: Per100g): string[] {
  const issues: string[] = [];
  const vals = [p.kcal, p.protein, p.carbs, p.fat, p.fiber ?? 0];
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) issues.push("negative_or_invalid");
  if (p.protein + p.carbs + p.fat > 100.5) issues.push("macros_exceed_100g");
  if (p.kcal > 950) issues.push("kcal_too_high");
  const atwater = p.protein * 4 + p.carbs * 4 + p.fat * 9;
  // Fiber (≈2 kcal/g), alcohol and polyols cause legit differences; use a wide band.
  if (atwater > 20 && Math.abs(p.kcal - atwater) / atwater > 0.35) issues.push("kcal_macro_mismatch");
  return issues;
}
