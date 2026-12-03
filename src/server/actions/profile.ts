"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { makeProfileSchema } from "@/lib/validation/profile";
import { planWeighIn } from "@/lib/calc/body";
import { toVilniusDate } from "@/lib/date";

export interface SaveProfileResult {
  status: "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Validate and save the profile. user_id always comes from the verified
 * session, never from the input. Used by onboarding (then redirects) and
 * settings (returns success).
 */
export async function saveProfile(input: unknown, mode: "onboarding" | "settings"): Promise<SaveProfileResult> {
  const { user, supabase } = await requireUser();
  const today = toVilniusDate();
  const parsed = makeProfileSchema(today).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Patikrinkite pažymėtus laukus.", fieldErrors };
  }
  const v = parsed.data;
  const bodyFat = v.bodyFatPct ?? null;

  const { profile, latestWeighIn } = await getProfile();

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      display_name: v.displayName,
      date_of_birth: v.dateOfBirth,
      sex: v.sex,
      height_cm: v.heightCm,
      body_fat_pct: bodyFat,
      activity_level: v.activityLevel,
      avg_daily_steps: v.avgDailySteps ?? null,
      workouts_per_week: v.workoutsPerWeek,
      goals: v.goals,
      dietary_preferences: v.dietaryPreferences,
      allergies: v.allergies,
      ...(mode === "onboarding" && !profile.onboarding_completed_at
        ? { onboarding_completed_at: new Date().toISOString() }
        : {}),
    })
    .eq("id", user.id);
  if (profileError) return { status: "error", message: "Nepavyko išsaugoti profilio. Bandykite dar kartą." };

  const plan = planWeighIn(latestWeighIn, today, v.weightKg, bodyFat);
  if (plan.action === "update") {
    const { error } = await supabase
      .from("body_metrics")
      .update({ weight_kg: v.weightKg, body_fat_pct: bodyFat })
      .eq("id", plan.id)
      .eq("user_id", user.id);
    if (error) return { status: "error", message: "Profilis išsaugotas, bet nepavyko išsaugoti svorio." };
  } else if (plan.action === "insert") {
    const { error } = await supabase
      .from("body_metrics")
      .insert({ user_id: user.id, measured_on: today, weight_kg: v.weightKg, body_fat_pct: bodyFat });
    if (error) return { status: "error", message: "Profilis išsaugotas, bet nepavyko išsaugoti svorio." };
  }

  revalidatePath("/", "layout");
  if (mode === "onboarding") redirect("/dashboard?welcome=1");
  return { status: "success", message: "Profilis atnaujintas." };
}
