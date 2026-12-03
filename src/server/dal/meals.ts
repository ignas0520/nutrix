import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MealType } from "@/lib/validation/nutrition";

/**
 * Find or create the day's meal of a type (one per type per day; race-safe).
 * Shared by the diary and photo logging actions; not a server action itself.
 */
export async function ensureMeal(supabase: SupabaseClient, userId: string, date: string, type: MealType): Promise<string> {
  const find = () =>
    supabase.from("meals").select("id").eq("user_id", userId).eq("eaten_on", date).eq("meal_type", type).eq("is_template", false).maybeSingle();
  const existing = await find();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return existing.data.id as string;
  const created = await supabase.from("meals").insert({ user_id: userId, eaten_on: date, meal_type: type }).select("id").single();
  if (!created.error) return created.data.id as string;
  if (created.error.code === "23505") {
    const again = await find();
    if (again.data) return again.data.id as string;
  }
  throw new Error(created.error.message);
}
