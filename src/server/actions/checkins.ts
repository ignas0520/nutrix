"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getRecentContext, toEvening, toMorning } from "@/server/dal/checkins";
import { AI_ERROR_MESSAGES, AiError, getAiProvider, safetyRules } from "@/server/ai";
import { addDays, toVilniusDate } from "@/lib/date";
import { agePolicy } from "@/lib/safety/age";
import { EVENING_TASK, MORNING_TASK, eveningPromptData, morningPromptData } from "@/lib/checkins";
import { eveningSchema, morningSchema } from "@/lib/validation/checkins";
import { isAllowedDiaryDate, isoDate } from "@/lib/validation/nutrition";
import type { ActionResult } from "./nutrition";

function refresh() {
  revalidatePath("/checkin");
  revalidatePath("/dashboard");
}

function zodFail(issues: { path: PropertyKey[]; message: string }[]): ActionResult<never> {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { status: "error", message: Object.values(fieldErrors)[0] ?? "Patikrinkite atsakymus.", fieldErrors };
}

/** Save (create or edit) the morning check-in. One per day; editing clears the old AI analysis. */
export async function saveMorningCheckin(input: unknown): Promise<ActionResult> {
  const parsed = morningSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error.issues);
  const v = parsed.data;
  if (!isAllowedDiaryDate(v.date, toVilniusDate())) return { status: "error", message: "Negalima pildyti ateities dienai." };
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("morning_checkins").upsert(
    {
      user_id: user.id,
      day: v.date,
      sleep_hours: v.sleepHours ?? null,
      sleep_quality: v.sleepQuality ?? null,
      energy: v.energy ?? null,
      mood: v.mood,
      soreness: v.soreness ?? null,
      pain_notes: v.painNotes,
      planned_workout: v.plannedWorkout,
      weight_kg: v.weightKg ?? null,
      notes: v.notes,
      ai_analysis: null,
      ai_generated_at: null,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "user_id,day" },
  );
  if (error) return { status: "error", message: "Nepavyko išsaugoti apklausos." };

  // Morning weight also becomes that day's weigh-in (updates an existing one that day).
  if (v.weightKg !== undefined) {
    const existing = await supabase
      .from("body_metrics")
      .select("id")
      .eq("user_id", user.id)
      .eq("measured_on", v.date)
      .not("weight_kg", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing.data) await supabase.from("body_metrics").update({ weight_kg: v.weightKg }).eq("id", existing.data.id).eq("user_id", user.id);
    else await supabase.from("body_metrics").insert({ user_id: user.id, measured_on: v.date, weight_kg: v.weightKg });
    revalidatePath("/progress");
  }
  refresh();
  return { status: "success", message: "Rytinė apklausa išsaugota." };
}

export async function saveEveningCheckin(input: unknown): Promise<ActionResult> {
  const parsed = eveningSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error.issues);
  const v = parsed.data;
  if (!isAllowedDiaryDate(v.date, toVilniusDate())) return { status: "error", message: "Negalima pildyti ateities dienai." };
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("evening_checkins").upsert(
    {
      user_id: user.id,
      day: v.date,
      workout_done: v.workoutDone ?? null,
      energy: v.energy ?? null,
      nutrition_rating: v.nutritionRating ?? null,
      meal_satisfaction: v.mealSatisfaction ?? null,
      mood: v.mood,
      pain_notes: v.painNotes,
      went_well: v.wentWell,
      improve_tomorrow: v.improveTomorrow,
      ai_reflection: null,
      ai_generated_at: null,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "user_id,day" },
  );
  if (error) return { status: "error", message: "Nepavyko išsaugoti apklausos." };
  refresh();
  return { status: "success", message: "Vakarinė apklausa išsaugota." };
}

const THROTTLE_MS = 20_000;

function aiFail(e: unknown): ActionResult<never> {
  const code = e instanceof AiError ? e.code : "failed";
  if (!(e instanceof AiError)) console.error("AI generation failed", e);
  return { status: "error", message: AI_ERROR_MESSAGES[code] };
}

/** Generate and store the AI morning analysis for a saved check-in. */
export async function generateMorningAnalysis(date: unknown): Promise<ActionResult<{ text: string }>> {
  const d = isoDate.safeParse(date);
  if (!d.success) return { status: "error", message: "Neteisinga data." };
  const { user, supabase } = await requireUser();
  const row = await supabase.from("morning_checkins").select("*").eq("user_id", user.id).eq("day", d.data).maybeSingle();
  if (!row.data) return { status: "error", message: "Pirmiausia užpildykite rytinę apklausą." };
  const last = row.data.ai_generated_at as string | null;
  if (last && Date.now() - Date.parse(last) < THROTTLE_MS) return { status: "error", message: "Analizė ką tik sugeneruota. Palaukite kelias sekundes." };

  const { profile } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, d.data);
  const [historyRes, recent] = await Promise.all([
    supabase.from("morning_checkins").select("*").eq("user_id", user.id).lt("day", d.data).gte("day", addDays(d.data, -14)),
    getRecentContext(d.data),
  ]);
  const history = ((historyRes.data ?? []) as Array<Record<string, unknown>>).map(toMorning);
  const today = toMorning(row.data as Record<string, unknown>);

  let text: string;
  try {
    const ai = getAiProvider();
    const res = await ai.generate({
      system: `${safetyRules({ isMinor: policy.group !== "adult" })}\n\n${MORNING_TASK}`,
      messages: [{ role: "user", content: morningPromptData(today, history, recent.context, policy.age) }],
      maxTokens: 4000,
    });
    text = res.text;
  } catch (e) {
    return aiFail(e);
  }
  await supabase
    .from("morning_checkins")
    .update({ ai_analysis: text, ai_generated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("day", d.data);
  refresh();
  return { status: "success", data: { text } };
}

export async function generateEveningReflection(date: unknown): Promise<ActionResult<{ text: string }>> {
  const d = isoDate.safeParse(date);
  if (!d.success) return { status: "error", message: "Neteisinga data." };
  const { user, supabase } = await requireUser();
  const [eRow, mRow] = await Promise.all([
    supabase.from("evening_checkins").select("*").eq("user_id", user.id).eq("day", d.data).maybeSingle(),
    supabase.from("morning_checkins").select("*").eq("user_id", user.id).eq("day", d.data).maybeSingle(),
  ]);
  if (!eRow.data) return { status: "error", message: "Pirmiausia užpildykite vakarinę apklausą." };
  const last = eRow.data.ai_generated_at as string | null;
  if (last && Date.now() - Date.parse(last) < THROTTLE_MS) return { status: "error", message: "Refleksija ką tik sugeneruota. Palaukite kelias sekundes." };

  const { profile } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, d.data);
  const { foodToday } = await getRecentContext(d.data);
  let text: string;
  try {
    const ai = getAiProvider();
    const res = await ai.generate({
      system: `${safetyRules({ isMinor: policy.group !== "adult" })}\n\n${EVENING_TASK}`,
      messages: [
        {
          role: "user",
          content: eveningPromptData(toEvening(eRow.data as Record<string, unknown>), mRow.data ? toMorning(mRow.data as Record<string, unknown>) : null, foodToday, policy.age),
        },
      ],
      maxTokens: 3000,
    });
    text = res.text;
  } catch (e) {
    return aiFail(e);
  }
  await supabase
    .from("evening_checkins")
    .update({ ai_reflection: text, ai_generated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("day", d.data);
  refresh();
  return { status: "success", data: { text } };
}
