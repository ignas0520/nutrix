"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { findFoodsByBarcode, type FoodItem } from "@/server/dal/nutrition";
import { fetchOffProduct } from "@/server/food/off";
import { cleanBarcode, isValidGtin, type ScannedProduct } from "@/lib/barcode";
import { foodSchema, grams, isAllowedDiaryDate, isoDate, mealType } from "@/lib/validation/nutrition";
import { toVilniusDate } from "@/lib/date";
import { addFoodToMeal, type ActionResult, type LoggedFeedback } from "./nutrition";

export type LookupResult =
  | { status: "local"; food: FoodItem }
  | { status: "found"; product: ScannedProduct }
  | { status: "not_found"; barcode: string }
  | { status: "invalid"; message: string }
  | { status: "error"; message: string; barcode: string };

/** Barcode → the user's saved copy / shared catalogue → Open Food Facts. */
export async function lookupBarcode(input: unknown): Promise<LookupResult> {
  if (typeof input !== "string" || input.length > 40) return { status: "invalid", message: "Neteisingas kodas." };
  const code = cleanBarcode(input);
  if (!isValidGtin(code)) {
    return { status: "invalid", message: "Kodas neatitinka brūkšninio kodo formato (8, 12, 13 ar 14 skaitmenų). Patikrinkite skaitmenis." };
  }
  await requireUser();
  const local = await findFoodsByBarcode(code);
  if (local[0]) return { status: "local", food: local[0] };

  const off = await fetchOffProduct(code);
  if (off.status === "found") return { status: "found", product: off.product };
  if (off.status === "not_found") return { status: "not_found", barcode: code };
  return { status: "error", message: off.message, barcode: code };
}

const saveScannedSchema = z.object({
  food: z.unknown(),
  add: z.object({ date: isoDate, mealType, grams }).optional(),
});

/**
 * Save a scanned product as the user's own food (a personal copy they can
 * correct), then optionally add it to the diary. Values come from the
 * confirmation form, so anything the user fixed is what gets stored.
 */
export async function saveScannedProduct(input: unknown): Promise<ActionResult<{ foodId: string; logged?: LoggedFeedback }>> {
  const outer = saveScannedSchema.safeParse(input);
  if (!outer.success) return { status: "error", message: "Neteisingi duomenys." };
  const parsed = foodSchema.safeParse(outer.data.food);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { status: "error", message: Object.values(fieldErrors)[0] ?? "Patikrinkite laukus.", fieldErrors };
  }
  const v = parsed.data;
  if (!v.barcode) return { status: "error", message: "Trūksta brūkšninio kodo." };
  const add = outer.data.add;
  if (add && !isAllowedDiaryDate(add.date, toVilniusDate())) return { status: "error", message: "Negalima įrašyti ateities dienai." };

  const { user, supabase } = await requireUser();
  const row = {
    name: v.name,
    brand: v.brand,
    barcode: v.barcode,
    preparation: v.preparation,
    kcal_100g: v.kcal,
    protein_100g: v.protein,
    carbs_100g: v.carbs,
    fat_100g: v.fat,
    fiber_100g: v.fiber ?? null,
    source: "off" as const,
    source_ref: v.barcode,
  };

  const existing = await supabase
    .from("foods")
    .select("id")
    .eq("user_id", user.id)
    .eq("barcode", v.barcode)
    .eq("preparation", v.preparation)
    .maybeSingle();
  if (existing.error) return { status: "error", message: "Nepavyko išsaugoti produkto." };

  let foodId: string;
  if (existing.data) {
    foodId = existing.data.id as string;
    const { error } = await supabase.from("foods").update(row).eq("id", foodId).eq("user_id", user.id);
    if (error) return { status: "error", message: "Nepavyko išsaugoti produkto." };
  } else {
    const { data, error } = await supabase.from("foods").insert({ ...row, user_id: user.id }).select("id").single();
    if (error) return { status: "error", message: "Nepavyko išsaugoti produkto." };
    foodId = data.id as string;
  }

  if (add) {
    const res = await addFoodToMeal({ date: add.date, mealType: add.mealType, foodId, grams: add.grams });
    if (res.status === "error") return { status: "error", message: `Produktas išsaugotas, bet nepavyko pridėti: ${res.message}` };
    revalidatePath("/scanner");
    return { status: "success", message: res.message, data: { foodId, logged: res.data } };
  }
  revalidatePath("/scanner");
  revalidatePath("/nutrition", "layout");
  return { status: "success", message: "Produktas išsaugotas.", data: { foodId } };
}
