"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { dayKcal, getFood, getRecipe, searchFoods, withLastPortions, type FoodItem } from "@/server/dal/nutrition";
import { ensureMeal } from "@/server/dal/meals";
import { toVilniusDate } from "@/lib/date";
import { foodDisplayName } from "@/lib/food-search";
import { recipeDiaryEntry } from "@/lib/calc/recipe";
import {
  addItemSchema,
  copyMealSchema,
  foodSchema,
  isAllowedDiaryDate,
  logRecipeSchema,
  recipeSchema,
  restoreItemSchema,
  saveTemplateSchema,
  type RestoreItemInput,
  updateItemSchema,
  useTemplateSchema,
  uuid,
} from "@/lib/validation/nutrition";

export interface ActionResult<T = undefined> {
  status: "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}

const fail = (message: string, fieldErrors?: Record<string, string>): ActionResult<never> => ({ status: "error", message, fieldErrors });

function zodFail(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string> = {};
  for (const i of error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  return fail(Object.values(fieldErrors)[0] ?? "Neteisingi duomenys.", fieldErrors);
}

function refresh() {
  revalidatePath("/nutrition", "layout");
  revalidatePath("/dashboard");
}


function snapshot(food: FoodItem) {
  return {
    food_id: food.id,
    food_name: foodDisplayName(food.name, food.preparation, food.brand),
    kcal_100g: food.per100.kcal,
    protein_100g: food.per100.protein,
    carbs_100g: food.per100.carbs,
    fat_100g: food.per100.fat,
    fiber_100g: food.per100.fiber,
    is_estimate: food.isEstimate,
  };
}

/* ───────────── search (called from the client) ───────────── */

export async function searchFoodsAction(query: string): Promise<FoodItem[]> {
  if (typeof query !== "string" || query.length > 120) return [];
  return withLastPortions(await searchFoods(query));
}

/* ───────────── diary items ───────────── */

/** What the UI shows after logging: "+230 kcal · šiandien 1 450 kcal". */
export interface LoggedFeedback {
  name: string;
  addedKcal: number;
  dayKcal: number;
}

export async function addFoodToMeal(input: unknown): Promise<ActionResult<LoggedFeedback>> {
  const parsed = addItemSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { date, mealType, foodId, grams } = parsed.data;
  if (!isAllowedDiaryDate(date, toVilniusDate())) return fail("Negalima įrašyti ateities dienai.");
  const { user, supabase } = await requireUser();
  const food = await getFood(foodId); // RLS: only shared or own foods resolve
  if (!food) return fail("Produktas nerastas.");
  try {
    const mealId = await ensureMeal(supabase, user.id, date, mealType);
    const { error } = await supabase.from("meal_items").insert({ user_id: user.id, meal_id: mealId, grams, ...snapshot(food) });
    if (error) return fail("Nepavyko pridėti. Bandykite dar kartą.");
  } catch {
    return fail("Nepavyko pridėti. Bandykite dar kartą.");
  }
  refresh();
  return {
    status: "success",
    message: `Pridėta: ${food.name}, ${grams} g.`,
    data: { name: food.name, addedKcal: Math.round((food.per100.kcal * grams) / 100), dayKcal: await dayKcal(date) },
  };
}

export async function updateItemGrams(input: unknown): Promise<ActionResult> {
  const parsed = updateItemSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase
    .from("meal_items")
    .update({ grams: parsed.data.grams })
    .eq("id", parsed.data.itemId)
    .eq("user_id", user.id)
    .select("id");
  if (error || !data?.length) return fail("Nepavyko pakeisti kiekio.");
  refresh();
  return { status: "success", message: "Kiekis pakeistas." };
}

/** Deletes a diary item and returns it, so the UI can offer "Atšaukti". */
export async function deleteItem(itemId: unknown): Promise<ActionResult<RestoreItemInput>> {
  const id = uuid.safeParse(itemId);
  if (!id.success) return fail("Neteisingas įrašas.");
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.from("meal_items").delete().eq("id", id.data).eq("user_id", user.id).select("*").maybeSingle();
  if (error) return fail("Nepavyko ištrinti.");
  refresh();
  if (!data) return { status: "success", message: "Įrašas ištrintas." };
  const r = data as Record<string, unknown>;
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    status: "success",
    message: "Įrašas ištrintas.",
    data: {
      mealId: r.meal_id as string,
      foodId: (r.food_id as string | null) ?? null,
      recipeId: (r.recipe_id as string | null) ?? null,
      grams: Number(r.grams),
      name: r.food_name as string,
      per100: { kcal: Number(r.kcal_100g), protein: Number(r.protein_100g), carbs: Number(r.carbs_100g), fat: Number(r.fat_100g), fiber: n(r.fiber_100g) },
      isEstimate: Boolean(r.is_estimate),
      aiConfidence: n(r.ai_confidence),
      createdAt: new Date(r.created_at as string).toISOString(),
    },
  };
}

/** Puts back an item removed a moment ago ("Atšaukti"). RLS + the same-owner trigger keep it in the user's own meal. */
export async function restoreItem(input: unknown): Promise<ActionResult> {
  const parsed = restoreItemSchema.safeParse(input);
  if (!parsed.success) return fail("Nepavyko atkurti.");
  const v = parsed.data;
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("meal_items").insert({
    user_id: user.id,
    meal_id: v.mealId,
    food_id: v.foodId,
    recipe_id: v.recipeId,
    grams: v.grams,
    food_name: v.name,
    kcal_100g: v.per100.kcal,
    protein_100g: v.per100.protein,
    carbs_100g: v.per100.carbs,
    fat_100g: v.per100.fat,
    fiber_100g: v.per100.fiber,
    is_estimate: v.isEstimate,
    ai_confidence: v.aiConfidence,
    created_at: v.createdAt,
  });
  if (error) return fail("Nepavyko atkurti.");
  refresh();
  return { status: "success", message: "Atkurta." };
}

/** Copy a meal type's items from another day (e.g. "same breakfast as yesterday"). */
export async function copyMeal(input: unknown): Promise<ActionResult> {
  const parsed = copyMealSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { fromDate, toDate, mealType } = parsed.data;
  if (!isAllowedDiaryDate(toDate, toVilniusDate())) return fail("Negalima įrašyti ateities dienai.");
  const { user, supabase } = await requireUser();
  const src = await supabase
    .from("meals")
    .select("meal_items(food_id, recipe_id, grams, food_name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_estimate)")
    .eq("user_id", user.id)
    .eq("eaten_on", fromDate)
    .eq("meal_type", mealType)
    .eq("is_template", false)
    .maybeSingle();
  const items = (src.data?.meal_items ?? []) as Record<string, unknown>[];
  if (src.error) return fail("Nepavyko nukopijuoti.");
  if (items.length === 0) return fail("Tą dieną šio valgio įrašų nėra.");
  try {
    const mealId = await ensureMeal(supabase, user.id, toDate, mealType);
    const { error } = await supabase.from("meal_items").insert(items.map((i) => ({ ...i, user_id: user.id, meal_id: mealId })));
    if (error) return fail("Nepavyko nukopijuoti.");
  } catch {
    return fail("Nepavyko nukopijuoti.");
  }
  refresh();
  return { status: "success", message: `Nukopijuota įrašų: ${items.length}.` };
}

/* ───────────── foods ───────────── */

export async function saveFood(input: unknown, foodId?: string): Promise<ActionResult<{ id: string }>> {
  const parsed = foodSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const { user, supabase } = await requireUser();
  const row = {
    name: v.name,
    brand: v.brand,
    preparation: v.preparation,
    kcal_100g: v.kcal,
    protein_100g: v.protein,
    carbs_100g: v.carbs,
    fat_100g: v.fat,
    fiber_100g: v.fiber ?? null,
    barcode: v.barcode,
  };
  if (foodId) {
    const id = uuid.safeParse(foodId);
    if (!id.success) return fail("Neteisingas produktas.");
    const { data, error } = await supabase.from("foods").update(row).eq("id", id.data).eq("user_id", user.id).select("id");
    if (error?.code === "23505") return fail("Jau turite produktą su šiuo brūkšniniu kodu.", { barcode: "Jau turite produktą su šiuo kodu." });
    if (error || !data?.length) return fail("Nepavyko išsaugoti produkto.");
    refresh();
    return { status: "success", message: "Produktas atnaujintas. Ankstesni dienoraščio įrašai nepasikeitė.", data: { id: id.data } };
  }
  const { data, error } = await supabase
    .from("foods")
    .insert({ ...row, user_id: user.id, source: "manual" })
    .select("id")
    .single();
  if (error?.code === "23505") return fail("Jau turite produktą su šiuo brūkšniniu kodu.", { barcode: "Jau turite produktą su šiuo kodu." });
  if (error) return fail("Nepavyko sukurti produkto.");
  refresh();
  return { status: "success", message: "Produktas sukurtas.", data: { id: data.id as string } };
}

export async function deleteFood(foodId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(foodId);
  if (!id.success) return fail("Neteisingas produktas.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("foods").delete().eq("id", id.data).eq("user_id", user.id);
  if (error?.code === "23503") return fail("Produktas naudojamas recepte. Pirmiausia pašalinkite jį iš recepto.");
  if (error) return fail("Nepavyko ištrinti produkto.");
  refresh();
  return { status: "success", message: "Produktas ištrintas. Dienoraščio įrašai išliko." };
}

export async function toggleFavorite(foodId: unknown): Promise<ActionResult<{ favorite: boolean }>> {
  const id = uuid.safeParse(foodId);
  if (!id.success) return fail("Neteisingas produktas.");
  const { user, supabase } = await requireUser();
  const existing = await supabase.from("favorite_foods").select("id").eq("user_id", user.id).eq("food_id", id.data).maybeSingle();
  if (existing.error) return fail("Nepavyko.");
  if (existing.data) {
    const { error } = await supabase.from("favorite_foods").delete().eq("id", existing.data.id);
    if (error) return fail("Nepavyko.");
    refresh();
    return { status: "success", data: { favorite: false }, message: "Pašalinta iš mėgstamų." };
  }
  const { error } = await supabase.from("favorite_foods").insert({ user_id: user.id, food_id: id.data });
  if (error) return fail("Nepavyko.");
  refresh();
  return { status: "success", data: { favorite: true }, message: "Pridėta prie mėgstamų." };
}

/* ───────────── saved meals (templates) ───────────── */

export async function saveMealAsTemplate(input: unknown): Promise<ActionResult> {
  const parsed = saveTemplateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { user, supabase } = await requireUser();
  const src = await supabase
    .from("meals")
    .select("meal_type, meal_items(food_id, recipe_id, grams, food_name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_estimate)")
    .eq("id", parsed.data.mealId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (src.error || !src.data) return fail("Valgis nerastas.");
  const items = src.data.meal_items as Record<string, unknown>[];
  if (items.length === 0) return fail("Šis valgis tuščias.");
  const tpl = await supabase
    .from("meals")
    .insert({ user_id: user.id, meal_type: src.data.meal_type, is_template: true, name: parsed.data.name })
    .select("id")
    .single();
  if (tpl.error) return fail("Nepavyko išsaugoti valgio.");
  const { error } = await supabase.from("meal_items").insert(items.map((i) => ({ ...i, user_id: user.id, meal_id: tpl.data.id })));
  if (error) {
    await supabase.from("meals").delete().eq("id", tpl.data.id);
    return fail("Nepavyko išsaugoti valgio.");
  }
  refresh();
  return { status: "success", message: `Išsaugota kaip „${parsed.data.name}“.` };
}

/**
 * Add a saved meal to the diary. Items whose product still exists use the
 * product's CURRENT values (re-read here, never from the client); deleted
 * products fall back to the saved snapshot. Amounts from the preview override
 * the saved grams; grams null leaves an item out.
 */
export async function addSavedMeal(input: unknown): Promise<ActionResult<LoggedFeedback>> {
  const parsed = useTemplateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { templateId, date, mealType, amounts } = parsed.data;
  if (!isAllowedDiaryDate(date, toVilniusDate())) return fail("Negalima įrašyti ateities dienai.");
  const { user, supabase } = await requireUser();
  const src = await supabase
    .from("meals")
    .select("name, meal_items(id, created_at, food_id, recipe_id, grams, food_name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_estimate)")
    .eq("id", templateId)
    .eq("user_id", user.id)
    .eq("is_template", true)
    .maybeSingle();
  if (src.error || !src.data) return fail("Išsaugotas valgis nerastas.");
  type Row = Record<string, unknown> & { id: string; created_at: string; food_id: string | null; grams: unknown };
  const rows = [...(src.data.meal_items as Row[])].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const override = new Map((amounts ?? []).map((a) => [a.index, a.grams]));
  const items: Record<string, unknown>[] = [];
  for (const [index, r] of rows.entries()) {
    const g = override.has(index) ? override.get(index)! : Number(r.grams);
    if (g === null) continue;
    const rest: Record<string, unknown> = { ...r };
    delete rest.id;
    delete rest.created_at;
    const food = r.food_id ? await getFood(r.food_id) : null;
    items.push({ ...rest, ...(food ? snapshot(food) : {}), grams: g });
  }
  if (items.length === 0) return fail("Nepasirinktas nė vienas produktas.");
  try {
    const mealId = await ensureMeal(supabase, user.id, date, mealType);
    const { error } = await supabase.from("meal_items").insert(items.map((i) => ({ ...i, user_id: user.id, meal_id: mealId })));
    if (error) return fail("Nepavyko pridėti.");
  } catch {
    return fail("Nepavyko pridėti.");
  }
  refresh();
  const addedKcal = Math.round(items.reduce((t, i) => t + (Number(i.kcal_100g) * Number(i.grams)) / 100, 0));
  const name = (src.data.name as string | null) ?? "valgis";
  return { status: "success", message: `Pridėta: ${name}.`, data: { name, addedKcal, dayKcal: await dayKcal(date) } };
}

export async function deleteSavedMeal(templateId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(templateId);
  if (!id.success) return fail("Neteisingas valgis.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("meals").delete().eq("id", id.data).eq("user_id", user.id).eq("is_template", true);
  if (error) return fail("Nepavyko ištrinti.");
  refresh();
  return { status: "success", message: "Išsaugotas valgis ištrintas." };
}

/* ───────────── recipes ───────────── */

export async function saveRecipe(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const { user, supabase } = await requireUser();
  const row = { name: v.name, servings: v.servings, cooked_weight_g: v.cookedWeightG ?? null, instructions: v.instructions };

  let recipeId = v.id;
  if (recipeId) {
    const { data, error } = await supabase.from("recipes").update(row).eq("id", recipeId).eq("user_id", user.id).select("id");
    if (error || !data?.length) return fail("Nepavyko išsaugoti recepto.");
    const del = await supabase.from("recipe_items").delete().eq("recipe_id", recipeId).eq("user_id", user.id);
    if (del.error) return fail("Nepavyko išsaugoti ingredientų.");
  } else {
    const { data, error } = await supabase.from("recipes").insert({ ...row, user_id: user.id }).select("id").single();
    if (error) return fail("Nepavyko sukurti recepto.");
    recipeId = data.id as string;
  }
  const { error } = await supabase
    .from("recipe_items")
    .insert(v.items.map((i, position) => ({ user_id: user.id, recipe_id: recipeId, food_id: i.foodId, grams: i.grams, position })));
  if (error) return fail("Nepavyko išsaugoti ingredientų. Patikrinkite, ar visi produktai dar egzistuoja.");
  refresh();
  return { status: "success", message: "Receptas išsaugotas.", data: { id: recipeId! } };
}

export async function deleteRecipe(recipeId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(recipeId);
  if (!id.success) return fail("Neteisingas receptas.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("recipes").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko ištrinti recepto.");
  refresh();
  return { status: "success", message: "Receptas ištrintas. Dienoraščio įrašai išliko." };
}

export async function logRecipe(input: unknown): Promise<ActionResult> {
  const parsed = logRecipeSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { recipeId, date, mealType, servings } = parsed.data;
  if (!isAllowedDiaryDate(date, toVilniusDate())) return fail("Negalima įrašyti ateities dienai.");
  const { user, supabase } = await requireUser();
  const recipe = await getRecipe(recipeId);
  if (!recipe) return fail("Receptas nerastas.");
  if (recipe.ingredients.length === 0) return fail("Receptas neturi ingredientų.");
  const entry = recipeDiaryEntry(recipe.nutrition, servings);
  try {
    const mealId = await ensureMeal(supabase, user.id, date, mealType);
    const { error } = await supabase.from("meal_items").insert({
      user_id: user.id,
      meal_id: mealId,
      recipe_id: recipe.id,
      food_id: null,
      food_name: `${recipe.name} (receptas)`,
      grams: Math.round(entry.grams * 10) / 10,
      kcal_100g: Math.round(entry.per100.kcal * 10) / 10,
      protein_100g: Math.round(entry.per100.protein * 100) / 100,
      carbs_100g: Math.round(entry.per100.carbs * 100) / 100,
      fat_100g: Math.round(entry.per100.fat * 100) / 100,
      fiber_100g: entry.per100.fiberComplete ? Math.round(entry.per100.fiber * 100) / 100 : null,
      is_estimate: recipe.ingredients.some((i) => i.food.isEstimate),
    });
    if (error) return fail("Nepavyko pridėti recepto.");
  } catch {
    return fail("Nepavyko pridėti recepto.");
  }
  refresh();
  return { status: "success", message: `Pridėta: ${recipe.name}, ${servings} porc.` };
}
