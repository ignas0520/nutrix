"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { toVilniusDate } from "@/lib/date";
import { planWeighIn } from "@/lib/calc/body";
import { stepsSchema, waterSchema, weightSchema, type LogResult } from "@/lib/validation/logs";
import { formatNumber } from "@/i18n";

const firstError = (issues: { message: string }[]) => issues[0]?.message ?? "Neteisinga reikšmė.";

function done(message: string): LogResult {
  revalidatePath("/dashboard");
  return { status: "success", message };
}

/** Add a water entry for today (Vilnius). */
export async function logWater(input: unknown): Promise<LogResult> {
  const parsed = waterSchema.safeParse(input);
  if (!parsed.success) return { status: "error", fieldError: firstError(parsed.error.issues) };
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("water_logs")
    .insert({ user_id: user.id, day: toVilniusDate(), ml: parsed.data.ml });
  if (error) return { status: "error", message: "Nepavyko išsaugoti. Bandykite dar kartą." };
  return done(`Pridėta ${formatNumber(parsed.data.ml)} ml vandens.`);
}

/** Remove today's most recent water entry (quick undo for a mis-tap). */
export async function undoLastWater(): Promise<LogResult> {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase
    .from("water_logs")
    .select("id, ml")
    .eq("user_id", user.id)
    .eq("day", toVilniusDate())
    .order("logged_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { status: "error", message: "Nepavyko atšaukti." };
  if (!data) return { status: "error", message: "Šiandien vandens įrašų nėra." };
  const del = await supabase.from("water_logs").delete().eq("id", data.id).eq("user_id", user.id);
  if (del.error) return { status: "error", message: "Nepavyko atšaukti." };
  return done(`Pašalinta ${formatNumber(data.ml)} ml.`);
}

/** Set today's total step count (replaces, does not add). */
export async function setTodaySteps(input: unknown): Promise<LogResult> {
  const parsed = stepsSchema.safeParse(input);
  if (!parsed.success) return { status: "error", fieldError: firstError(parsed.error.issues) };
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("step_logs")
    .upsert(
      { user_id: user.id, day: toVilniusDate(), steps: parsed.data.steps, source: "manual" },
      { onConflict: "user_id,day" },
    );
  if (error) return { status: "error", message: "Nepavyko išsaugoti. Bandykite dar kartą." };
  return done(`Šiandien: ${formatNumber(parsed.data.steps)} žingsn.`);
}

/** Today's weigh-in: updates today's entry if one exists, otherwise adds one. */
export async function logWeight(input: unknown): Promise<LogResult> {
  const parsed = weightSchema.safeParse(input);
  if (!parsed.success) return { status: "error", fieldError: firstError(parsed.error.issues) };
  const { user, supabase } = await requireUser();
  const { latestWeighIn } = await getProfile();
  const today = toVilniusDate();
  const kg = parsed.data.weightKg;
  // Keep body fat from today's entry if it exists; a quick weigh-in doesn't change it.
  const bf = latestWeighIn?.measuredOn === today ? latestWeighIn.bodyFatPct : null;
  const plan = planWeighIn(latestWeighIn, today, kg, bf);
  // Same value as last time but on a new day is still a new weigh-in.
  const action = plan.action === "none" && latestWeighIn?.measuredOn !== today ? { action: "insert" as const } : plan;

  if (action.action === "update") {
    const { error } = await supabase.from("body_metrics").update({ weight_kg: kg }).eq("id", action.id).eq("user_id", user.id);
    if (error) return { status: "error", message: "Nepavyko išsaugoti. Bandykite dar kartą." };
  } else if (action.action === "insert") {
    const { error } = await supabase.from("body_metrics").insert({ user_id: user.id, measured_on: today, weight_kg: kg });
    if (error) return { status: "error", message: "Nepavyko išsaugoti. Bandykite dar kartą." };
  }
  revalidatePath("/settings");
  return done(`Svoris įrašytas: ${formatNumber(kg)} kg.`);
}
