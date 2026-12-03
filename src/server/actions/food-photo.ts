"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getFood, searchFoods, type FoodItem } from "@/server/dal/nutrition";
import { AI_ERROR_MESSAGES, AiError, getAiProvider, isAiConfigured, safetyRules } from "@/server/ai";
import { agePolicy } from "@/lib/safety/age";
import { toVilniusDate } from "@/lib/date";
import { foodDisplayName } from "@/lib/food-search";
import { isAllowedDiaryDate } from "@/lib/validation/nutrition";
import { ensureMeal } from "@/server/dal/meals";
import {
  FOOD_PHOTO_JSON_SCHEMA,
  FOOD_PHOTO_TASK,
  parseImageDataUrl,
  photoLimitCheck,
  sanitizeAnalysis,
  savePhotoItemsSchema,
  type PhotoItem,
} from "@/lib/food-photo";

export interface PhotoMatch {
  id: string;
  label: string;
  per100: FoodItem["per100"];
}

export interface AnalyzedItem extends PhotoItem {
  /** Up to 3 catalogue foods matching the AI's search term (user may pick one instead of the AI values). */
  matches: PhotoMatch[];
}

export type AnalyzeResult =
  | { status: "success"; items: AnalyzedItem[]; note: string; isFood: boolean }
  | { status: "error"; message: string };

/**
 * Sends one downscaled photo to the AI and returns suggested foods + portions.
 * Nothing is saved here (the photo is never stored); the user confirms first.
 */
export async function analyzeFoodPhoto(input: { image: unknown }): Promise<AnalyzeResult> {
  if (!isAiConfigured()) return { status: "error", message: AI_ERROR_MESSAGES.not_configured };
  const img = parseImageDataUrl(input?.image);
  if (!img.ok) return { status: "error", message: img.error };

  const { user, supabase } = await requireUser();
  const limit = await checkLimit(supabase, user.id);
  if (!limit.ok) return { status: "error", message: limit.message };
  // Count the attempt before calling the AI, so failures still count towards the limit.
  await supabase.from("ai_usage_events").insert({ user_id: user.id, kind: "food_photo" });

  const { profile } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, toVilniusDate());

  let analysis;
  try {
    const res = await getAiProvider().generate({
      system: `${safetyRules({ isMinor: policy.group !== "adult" })}\n\n${FOOD_PHOTO_TASK}`,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", mediaType: img.mediaType, base64: img.base64 },
            { type: "text", text: "Atpažink maistą šioje nuotraukoje." },
          ],
        },
      ],
      jsonSchema: FOOD_PHOTO_JSON_SCHEMA,
      maxTokens: 4000,
    });
    analysis = sanitizeAnalysis(res.text);
  } catch (e) {
    if (e instanceof AiError) return { status: "error", message: AI_ERROR_MESSAGES[e.code] };
    console.error("Food photo analysis failed", e);
    return { status: "error", message: "Nepavyko atpažinti nuotraukos. Bandykite kitą kampą ar geresnį apšvietimą." };
  }

  const items = await Promise.all(
    analysis.items.map(async (i): Promise<AnalyzedItem> => {
      const found = i.searchTerm ? await searchFoods(i.searchTerm, 3).catch(() => []) : [];
      return {
        ...i,
        matches: found.map((f) => ({ id: f.id, label: foodDisplayName(f.name, f.preparation, f.brand), per100: f.per100 })),
      };
    }),
  );
  return { status: "success", items, note: analysis.note, isFood: analysis.isFood };
}

async function checkLimit(supabase: SupabaseClient, userId: string) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data } = await supabase
    .from("ai_usage_events")
    .select("created_at")
    .eq("user_id", userId)
    .eq("kind", "food_photo")
    .gte("created_at", since);
  return photoLimitCheck((data ?? []).map((r) => Date.parse(r.created_at as string)), Date.now());
}

/** Log the items the user confirmed. All are stored as estimates with the AI confidence. */
export async function saveFoodPhotoItems(input: unknown): Promise<{ status: "success" | "error"; message: string }> {
  const parsed = savePhotoItemsSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Neteisingi duomenys." };
  const { date, mealType, items } = parsed.data;
  if (!isAllowedDiaryDate(date, toVilniusDate())) return { status: "error", message: "Negalima įrašyti ateities dienai." };
  const { user, supabase } = await requireUser();

  const rows = [];
  for (const i of items) {
    // A chosen catalogue food is re-read on the server (RLS), never trusted from the client.
    const food = i.foodId ? await getFood(i.foodId) : null;
    if (i.foodId && !food) return { status: "error", message: "Pasirinktas produktas nerastas." };
    const per100 = food ? food.per100 : i.per100;
    rows.push({
      user_id: user.id,
      food_id: food?.id ?? null,
      food_name: food ? foodDisplayName(food.name, food.preparation, food.brand) : i.name,
      grams: Math.round(i.grams * 10) / 10,
      kcal_100g: per100.kcal,
      protein_100g: per100.protein,
      carbs_100g: per100.carbs,
      fat_100g: per100.fat,
      fiber_100g: per100.fiber,
      is_estimate: true, // the portion comes from a photo
      ai_confidence: Math.round(i.confidence * 100) / 100,
    });
  }

  try {
    const mealId = await ensureMeal(supabase, user.id, date, mealType);
    const { error } = await supabase.from("meal_items").insert(rows.map((r) => ({ ...r, meal_id: mealId })));
    if (error) return { status: "error", message: "Nepavyko įrašyti. Bandykite dar kartą." };
  } catch {
    return { status: "error", message: "Nepavyko įrašyti. Bandykite dar kartą." };
  }
  revalidatePath("/nutrition", "layout");
  revalidatePath("/dashboard");
  return { status: "success", message: rows.length === 1 ? "Įrašytas 1 produktas." : `Įrašyta produktų: ${rows.length}.` };
}
