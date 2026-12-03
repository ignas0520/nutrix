import "server-only";
import { requireUser } from "@/server/auth";
import { escapeLike, foodDisplayName, foodSourceLabel, rankFoods, searchStems } from "@/lib/food-search";
import { nutrientsForGrams, roundNutrients, sumNutrients, type Nutrients, type Per100g } from "@/lib/calc/nutrition";
import { recipeNutrition, type RecipeNutrition } from "@/lib/calc/recipe";
import { MEAL_TYPES, type MealType } from "@/lib/validation/nutrition";

export type Preparation = "raw" | "cooked" | "na";

export interface FoodItem {
  id: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  preparation: Preparation;
  per100: Per100g;
  source: string;
  /** e.g. "usda-fdc:171287", an Open Food Facts barcode, or "manual-example". */
  sourceRef?: string | null;
  /** Grams the user logged last time for this food (pre-fills the amount). */
  lastGrams?: number | null;
  isOwn: boolean;
  isEstimate: boolean;
}

const FOOD_COLS =
  "id, user_id, name, brand, barcode, preparation, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, source, source_ref, is_estimate";

type FoodRow = {
  id: string;
  user_id: string | null;
  name: string;
  brand: string | null;
  barcode: string | null;
  preparation: Preparation;
  kcal_100g: unknown;
  protein_100g: unknown;
  carbs_100g: unknown;
  fat_100g: unknown;
  fiber_100g: unknown;
  source: string;
  source_ref?: string | null;
  is_estimate: boolean;
};

const num = (v: unknown) => Number(v);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function toFoodItem(r: FoodRow, uid: string): FoodItem {
  return {
    id: r.id,
    name: r.name,
    brand: r.brand,
    barcode: r.barcode,
    preparation: r.preparation,
    per100: {
      kcal: num(r.kcal_100g),
      protein: num(r.protein_100g),
      carbs: num(r.carbs_100g),
      fat: num(r.fat_100g),
      fiber: numOrNull(r.fiber_100g),
    },
    source: r.source,
    sourceRef: r.source_ref ?? null,
    isOwn: r.user_id === uid,
    isEstimate: r.is_estimate,
  };
}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return res.data as T;
}

/** Accent-insensitive search over the shared catalogue + the user's own foods (RLS). */
export async function searchFoods(query: string, limit = 30): Promise<FoodItem[]> {
  // Stems, so inflected Lithuanian forms match ("kiaušiniai" → "Kiaušinis").
  const stems = searchStems(query);
  if (stems.length === 0) return [];
  const { user, supabase } = await requireUser();
  let q = supabase.from("foods").select(FOOD_COLS);
  for (const t of stems) q = q.ilike("search_text", `%${escapeLike(t)}%`);
  const rows = check(await q.order("name").limit(Math.max(limit, 60)), "produktai") as FoodRow[];
  return rankFoods(
    rows.map((r) => toFoodItem(r, user.id)),
    query,
  ).slice(0, limit);
}

export async function getFood(id: string): Promise<FoodItem | null> {
  const { user, supabase } = await requireUser();
  const row = check(await supabase.from("foods").select(FOOD_COLS).eq("id", id).maybeSingle(), "produktas") as FoodRow | null;
  return row ? toFoodItem(row, user.id) : null;
}

export async function getFavoriteIds(): Promise<Set<string>> {
  const { user, supabase } = await requireUser();
  const rows = check(await supabase.from("favorite_foods").select("food_id").eq("user_id", user.id), "mėgstami") as Array<{ food_id: string }>;
  return new Set(rows.map((r) => r.food_id));
}

/**
 * The amount (g) last logged for each food, newest diary entry wins.
 * Lets every "add" screen open on the portion the user actually eats.
 */
export async function lastPortions(foodIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(foodIds)].slice(0, 100);
  if (!ids.length) return new Map();
  const { user, supabase } = await requireUser();
  const res = await supabase
    .from("meal_items")
    .select("food_id, grams")
    .eq("user_id", user.id)
    .in("food_id", ids)
    .order("created_at", { ascending: false })
    .limit(500);
  const out = new Map<string, number>();
  for (const r of (res.data ?? []) as Array<{ food_id: string; grams: unknown }>) {
    if (!out.has(r.food_id)) out.set(r.food_id, Number(r.grams));
  }
  return out;
}

/** Adds `lastGrams` to foods (one query). */
export async function withLastPortions(foods: FoodItem[]): Promise<FoodItem[]> {
  if (!foods.length) return foods;
  const last = await lastPortions(foods.map((f) => f.id));
  return foods.map((f) => ({ ...f, lastGrams: last.get(f.id) ?? null }));
}

/** kcal logged on a day so far (for the "šiandien …" feedback after adding). */
export async function dayKcal(date: string): Promise<number> {
  const { user, supabase } = await requireUser();
  const res = await supabase
    .from("meals")
    .select("meal_items(grams, kcal_100g)")
    .eq("user_id", user.id)
    .eq("eaten_on", date)
    .eq("is_template", false);
  const meals = (res.data ?? []) as Array<{ meal_items: Array<{ grams: unknown; kcal_100g: unknown }> }>;
  return Math.round(meals.reduce((s, m) => s + m.meal_items.reduce((t, i) => t + (Number(i.kcal_100g) * Number(i.grams)) / 100, 0), 0));
}

export async function getFavoriteFoods(): Promise<FoodItem[]> {
  const { user, supabase } = await requireUser();
  const rows = check(
    await supabase.from("favorite_foods").select(`foods(${FOOD_COLS})`).eq("user_id", user.id).order("created_at", { ascending: false }),
    "mėgstami",
  ) as unknown as Array<{ foods: FoodRow | null }>;
  return withLastPortions(rows.flatMap((r) => (r.foods ? [toFoodItem(r.foods, user.id)] : [])));
}

/** Foods logged most recently (distinct), newest first. */
export async function getRecentFoods(limit = 15): Promise<FoodItem[]> {
  const { user, supabase } = await requireUser();
  const items = check(
    await supabase
      .from("meal_items")
      .select("food_id")
      .eq("user_id", user.id)
      .not("food_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(200),
    "naujausi",
  ) as Array<{ food_id: string }>;
  const ids = [...new Set(items.map((i) => i.food_id))].slice(0, limit);
  if (ids.length === 0) return [];
  const rows = check(await supabase.from("foods").select(FOOD_COLS).in("id", ids), "naujausi") as FoodRow[];
  const byId = new Map(rows.map((r) => [r.id, toFoodItem(r, user.id)]));
  return withLastPortions(ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])));
}

/** Foods with this barcode visible to the user; the user's own copy first. */
export async function findFoodsByBarcode(barcode: string): Promise<FoodItem[]> {
  const { user, supabase } = await requireUser();
  const rows = check(await supabase.from("foods").select(FOOD_COLS).eq("barcode", barcode).limit(10), "brūkšninis kodas") as FoodRow[];
  return withLastPortions(rows.map((r) => toFoodItem(r, user.id)).sort((a, b) => Number(b.isOwn) - Number(a.isOwn)));
}

/** Products the user saved from scanning, most recently updated first. */
export async function getRecentScans(limit = 10): Promise<FoodItem[]> {
  const { user, supabase } = await requireUser();
  const rows = check(
    await supabase
      .from("foods")
      .select(FOOD_COLS)
      .eq("user_id", user.id)
      .not("barcode", "is", null)
      .order("updated_at", { ascending: false })
      .limit(limit),
    "nuskenuoti produktai",
  ) as FoodRow[];
  return withLastPortions(rows.map((r) => toFoodItem(r, user.id)));
}

export async function getOwnFoods(): Promise<FoodItem[]> {
  const { user, supabase } = await requireUser();
  const rows = check(await supabase.from("foods").select(FOOD_COLS).eq("user_id", user.id).order("name"), "mano produktai") as FoodRow[];
  return rows.map((r) => toFoodItem(r, user.id));
}

/* ───────────── diary ───────────── */

export interface DiaryItem {
  id: string;
  name: string;
  grams: number;
  per100: Per100g;
  nutrients: Nutrients;
  isEstimate: boolean;
  foodId: string | null;
  recipeId: string | null;
}

export interface DiaryMeal {
  id: string | null;
  type: MealType;
  items: DiaryItem[];
  totals: Nutrients;
}

export interface DiaryDay {
  date: string;
  meals: Record<MealType, DiaryMeal>;
  totals: Nutrients;
  itemCount: number;
}

type ItemRow = {
  id: string;
  food_name: string;
  grams: unknown;
  kcal_100g: unknown;
  protein_100g: unknown;
  carbs_100g: unknown;
  fat_100g: unknown;
  fiber_100g: unknown;
  is_estimate: boolean;
  food_id: string | null;
  recipe_id: string | null;
  created_at: string;
};

const ITEM_COLS = "id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_estimate, food_id, recipe_id, created_at";

function toDiaryItem(r: ItemRow): DiaryItem {
  const per100 = {
    kcal: num(r.kcal_100g),
    protein: num(r.protein_100g),
    carbs: num(r.carbs_100g),
    fat: num(r.fat_100g),
    fiber: numOrNull(r.fiber_100g),
  };
  const grams = num(r.grams);
  return {
    id: r.id,
    name: r.food_name,
    grams,
    per100,
    nutrients: roundNutrients(nutrientsForGrams(per100, grams)),
    isEstimate: r.is_estimate,
    foodId: r.food_id,
    recipeId: r.recipe_id,
  };
}

export async function getDiaryDay(date: string): Promise<DiaryDay> {
  const { user, supabase } = await requireUser();
  const rows = check(
    await supabase
      .from("meals")
      .select(`id, meal_type, meal_items(${ITEM_COLS})`)
      .eq("user_id", user.id)
      .eq("eaten_on", date)
      .eq("is_template", false),
    "dienoraštis",
  ) as unknown as Array<{ id: string; meal_type: MealType; meal_items: ItemRow[] }>;

  const meals = Object.fromEntries(
    MEAL_TYPES.map((t) => [t, { id: null, type: t, items: [], totals: roundNutrients(sumNutrients([])) }]),
  ) as unknown as Record<MealType, DiaryMeal>;

  for (const m of rows) {
    const items = [...m.meal_items].sort((a, b) => a.created_at.localeCompare(b.created_at)).map(toDiaryItem);
    meals[m.meal_type] = {
      id: m.id,
      type: m.meal_type,
      items,
      totals: roundNutrients(sumNutrients(items.map((i) => nutrientsForGrams(i.per100, i.grams)))),
    };
  }
  const all = MEAL_TYPES.flatMap((t) => meals[t].items);
  return {
    date,
    meals,
    totals: roundNutrients(sumNutrients(all.map((i) => nutrientsForGrams(i.per100, i.grams)))),
    itemCount: all.length,
  };
}

/* ───────────── saved meals ───────────── */

export interface SavedMealItem {
  /** Index in the saved meal (stable key for amount overrides). */
  index: number;
  name: string;
  grams: number;
  /** Current product values when the food still exists, else the saved snapshot. */
  per100: Per100g;
  current: boolean;
  source: string | null;
  isEstimate: boolean;
}

export interface SavedMeal {
  id: string;
  name: string;
  mealType: MealType;
  itemCount: number;
  totals: Nutrients;
  itemNames: string[];
  items: SavedMealItem[];
}

export async function getSavedMeals(): Promise<SavedMeal[]> {
  const { user, supabase } = await requireUser();
  const rows = check(
    await supabase
      .from("meals")
      .select(`id, name, meal_type, meal_items(${ITEM_COLS})`)
      .eq("user_id", user.id)
      .eq("is_template", true)
      .order("created_at", { ascending: false }),
    "išsaugoti valgiai",
  ) as unknown as Array<{ id: string; name: string | null; meal_type: MealType; meal_items: ItemRow[] }>;
  const foodIds = [...new Set(rows.flatMap((m) => m.meal_items.map((i) => i.food_id).filter((x): x is string => !!x)))];
  const foods = foodIds.length
    ? new Map(((check(await supabase.from("foods").select(FOOD_COLS).in("id", foodIds), "produktai") as FoodRow[]).map((r) => [r.id, toFoodItem(r, user.id)])))
    : new Map<string, FoodItem>();
  return rows.map((m) => {
    const sorted = [...m.meal_items].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    const savedItems: SavedMealItem[] = sorted.map((r, index) => {
      const d = toDiaryItem(r);
      const food = d.foodId ? foods.get(d.foodId) : undefined;
      return {
        index,
        name: food ? foodDisplayName(food.name, food.preparation, food.brand) : d.name,
        grams: d.grams,
        per100: food ? food.per100 : d.per100,
        current: !!food,
        source: food ? foodSourceLabel(food) : null,
        isEstimate: food ? food.isEstimate : d.isEstimate,
      };
    });
    const items = savedItems.map((i) => ({ name: i.name, per100: i.per100, grams: i.grams }));
    return {
      items: savedItems,
      id: m.id,
      name: m.name ?? "Valgis",
      mealType: m.meal_type,
      itemCount: items.length,
      itemNames: items.map((i) => i.name),
      totals: roundNutrients(sumNutrients(items.map((i) => nutrientsForGrams(i.per100, i.grams)))),
    };
  });
}

/* ───────────── recipes ───────────── */

export interface RecipeSummary {
  id: string;
  name: string;
  servings: number;
  cookedWeightG: number | null;
  instructions: string | null;
  nutrition: RecipeNutrition;
  ingredients: Array<{ foodId: string; grams: number; food: FoodItem }>;
}

type RecipeRow = {
  id: string;
  name: string;
  servings: unknown;
  cooked_weight_g: unknown;
  instructions: string | null;
  recipe_items: Array<{ food_id: string; grams: unknown; position: number; foods: FoodRow | null }>;
};

function toRecipe(r: RecipeRow, uid: string): RecipeSummary {
  const ingredients = [...r.recipe_items]
    .sort((a, b) => a.position - b.position)
    .flatMap((i) => (i.foods ? [{ foodId: i.food_id, grams: num(i.grams), food: toFoodItem(i.foods, uid) }] : []));
  const servings = num(r.servings);
  const cooked = numOrNull(r.cooked_weight_g);
  return {
    id: r.id,
    name: r.name,
    servings,
    cookedWeightG: cooked,
    instructions: r.instructions,
    ingredients,
    nutrition: recipeNutrition(
      ingredients.map((i) => ({ per100: i.food.per100, grams: i.grams })),
      servings,
      cooked,
    ),
  };
}

const RECIPE_SELECT = `id, name, servings, cooked_weight_g, instructions, recipe_items(food_id, grams, position, foods(${FOOD_COLS}))`;

export async function getRecipes(): Promise<RecipeSummary[]> {
  const { user, supabase } = await requireUser();
  const rows = check(
    await supabase.from("recipes").select(RECIPE_SELECT).eq("user_id", user.id).order("name"),
    "receptai",
  ) as unknown as RecipeRow[];
  return rows.map((r) => toRecipe(r, user.id));
}

export async function getRecipe(id: string): Promise<RecipeSummary | null> {
  const { user, supabase } = await requireUser();
  const row = check(
    await supabase.from("recipes").select(RECIPE_SELECT).eq("id", id).eq("user_id", user.id).maybeSingle(),
    "receptas",
  ) as unknown as RecipeRow | null;
  return row ? toRecipe(row, user.id) : null;
}
