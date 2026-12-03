import { nutrientsForGrams, scaleNutrients, sumNutrients, type Nutrients, type Per100g } from "./nutrition";

export interface RecipeIngredient {
  per100: Per100g;
  grams: number;
}

export interface RecipeNutrition {
  total: Nutrients;
  perServing: Nutrients;
  rawWeightG: number;
  /** Measured weight of the finished dish, if entered. */
  cookedWeightG: number | null;
  servings: number;
  /** Per 100 g of the finished dish, only if the cooked weight is known. */
  per100gCooked: Nutrients | null;
}

/**
 * Recipe totals from ingredient quantities. Ingredients should be entered as
 * they were weighed (raw pasta vs cooked pasta have different values).
 * Water loss/gain during cooking changes weight, not nutrients, so per-100 g of
 * the dish needs the measured cooked weight.
 */
export function recipeNutrition(
  ingredients: readonly RecipeIngredient[],
  servings: number,
  cookedWeightG?: number | null,
): RecipeNutrition {
  if (!(servings > 0)) throw new RangeError("servings must be > 0");
  const total = sumNutrients(ingredients.map((i) => nutrientsForGrams(i.per100, i.grams)));
  const rawWeightG = ingredients.reduce((s, i) => s + i.grams, 0);
  const cooked = cookedWeightG && cookedWeightG > 0 ? cookedWeightG : null;
  const per100gCooked = cooked ? scaleNutrients(total, 100 / cooked) : null;
  return { total, perServing: scaleNutrients(total, 1 / servings), rawWeightG, cookedWeightG: cooked, servings, per100gCooked };
}

/** Nutrients for logging a number of servings of a recipe. */
export function recipeServings(n: RecipeNutrition, servingsEaten: number): Nutrients {
  if (!(servingsEaten > 0)) throw new RangeError("servingsEaten must be > 0");
  return scaleNutrients(n.perServing, servingsEaten);
}

/**
 * How a recipe is stored in the diary: per-100 g values of the dish plus the
 * grams eaten. Uses the cooked weight if known, otherwise the summed raw
 * ingredient weight, so per-serving nutrients are the same either way.
 */
export function recipeDiaryEntry(n: RecipeNutrition, servingsEaten: number) {
  if (!(servingsEaten > 0)) throw new RangeError("servingsEaten must be > 0");
  const basisG = n.cookedWeightG ?? n.rawWeightG;
  if (!(basisG > 0)) throw new RangeError("recipe has no weight");
  const per100 = scaleNutrients(n.total, 100 / basisG);
  return { per100, grams: (basisG / n.servings) * servingsEaten };
}
