import "server-only";
import { cache } from "react";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import type { LatestWeighIn } from "@/lib/calc/body";
import type { ProfileInput } from "@/lib/validation/profile";

const num = z.coerce.number();

/** DB row shape we rely on, validated so a schema drift fails loudly. */
const profileRow = z.object({
  id: z.string(),
  display_name: z.string().nullable(),
  date_of_birth: z.string().nullable(),
  sex: z.enum(["female", "male", "unspecified"]),
  height_cm: num.nullable(),
  body_fat_pct: num.nullable(),
  activity_level: z.enum(["sedentary", "light", "moderate", "active", "very_active"]).nullable(),
  avg_daily_steps: z.number().nullable(),
  workouts_per_week: z.number().nullable(),
  goals: z.array(z.string()),
  dietary_preferences: z.array(z.string()),
  allergies: z.array(z.string()),
  onboarding_completed_at: z.string().nullable(),
});
export type ProfileRow = z.infer<typeof profileRow>;

const weighInRow = z.object({
  id: z.string(),
  measured_on: z.string(),
  weight_kg: num.nullable(),
  body_fat_pct: num.nullable(),
});

export interface ProfileWithWeight {
  profile: ProfileRow;
  latestWeighIn: LatestWeighIn | null;
  email: string | undefined;
}

/** Current user's profile + latest weigh-in. Cached per request. */
export const getProfile = cache(async (): Promise<ProfileWithWeight> => {
  const { user, supabase } = await requireUser();
  const [p, w] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("body_metrics")
      .select("id, measured_on, weight_kg, body_fat_pct")
      .eq("user_id", user.id)
      .not("weight_kg", "is", null)
      .order("measured_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (p.error) throw new Error(`Nepavyko įkelti profilio: ${p.error.message}`);
  if (w.error) throw new Error(`Nepavyko įkelti svorio: ${w.error.message}`);
  const profile = profileRow.parse(p.data);
  const latest = w.data ? weighInRow.parse(w.data) : null;
  return {
    profile,
    email: user.email,
    latestWeighIn: latest
      ? { id: latest.id, measuredOn: latest.measured_on, weightKg: latest.weight_kg, bodyFatPct: latest.body_fat_pct }
      : null,
  };
});

/** Form initial values from stored data (strings where the form edits text). */
export function toFormValues({ profile, latestWeighIn }: ProfileWithWeight): ProfileInput {
  const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
  return {
    displayName: profile.display_name ?? "",
    dateOfBirth: profile.date_of_birth ?? "",
    sex: profile.sex,
    heightCm: s(profile.height_cm),
    weightKg: s(latestWeighIn?.weightKg),
    bodyFatPct: s(latestWeighIn?.bodyFatPct ?? profile.body_fat_pct),
    activityLevel: profile.activity_level ?? undefined,
    avgDailySteps: profile.avg_daily_steps === null ? "" : String(profile.avg_daily_steps),
    workoutsPerWeek: profile.workouts_per_week === null ? "" : String(profile.workouts_per_week),
    goals: profile.goals as ProfileInput["goals"],
    dietaryPreferences: profile.dietary_preferences as ProfileInput["dietaryPreferences"],
    allergies: profile.allergies,
  };
}
