"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { toVilniusDate } from "@/lib/date";
import { formatNumber } from "@/i18n";
import { activitySchema, stepsForDateSchema, ACTIVITY_LABELS } from "@/lib/validation/activity";
import { isAllowedDiaryDate, isoDate, uuid } from "@/lib/validation/nutrition";
import type { ActionResult } from "./nutrition";

function refresh() {
  revalidatePath("/activity");
  revalidatePath("/dashboard");
}

function zodFail(issues: { path: PropertyKey[]; message: string }[]): ActionResult<never> {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { status: "error", message: Object.values(fieldErrors)[0] ?? "Neteisingi duomenys.", fieldErrors };
}

/** Set (replace) the step total for any past day or today. */
export async function setStepsForDate(input: unknown): Promise<ActionResult> {
  const parsed = stepsForDateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error.issues);
  const { date, steps } = parsed.data;
  if (!isAllowedDiaryDate(date, toVilniusDate())) return { status: "error", message: "Negalima įrašyti ateities dienai." };
  const { user, supabase } = await requireUser();
  const { error } = await supabase
    .from("step_logs")
    .upsert({ user_id: user.id, day: date, steps, source: "manual" }, { onConflict: "user_id,day" });
  if (error) return { status: "error", message: "Nepavyko išsaugoti žingsnių." };
  refresh();
  return { status: "success", message: `Išsaugota: ${formatNumber(steps)} žingsn.` };
}

export async function deleteStepsForDate(input: unknown): Promise<ActionResult> {
  const date = isoDate.safeParse(input);
  if (!date.success) return { status: "error", message: "Neteisinga data." };
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("step_logs").delete().eq("user_id", user.id).eq("day", date.data);
  if (error) return { status: "error", message: "Nepavyko ištrinti." };
  refresh();
  return { status: "success", message: "Žingsnių įrašas ištrintas." };
}

/** Create or update an activity. PE class is just type "pe_class". */
export async function saveActivity(input: unknown): Promise<ActionResult> {
  const parsed = activitySchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error.issues);
  const v = parsed.data;
  if (!isAllowedDiaryDate(v.date, toVilniusDate())) return { status: "error", message: "Negalima įrašyti ateities dienai." };
  const { user, supabase } = await requireUser();
  const row = {
    day: v.date,
    activity_type: v.type,
    custom_name: v.type === "other" ? v.customName : null,
    duration_min: v.durationMin,
    intensity: v.intensity,
    is_pe_class: v.type === "pe_class",
    steps_included: v.stepsIncluded,
    notes: v.notes,
  };
  const label = v.type === "other" ? (v.customName ?? "Veikla") : ACTIVITY_LABELS[v.type];
  if (v.id) {
    const { data, error } = await supabase.from("activity_logs").update(row).eq("id", v.id).eq("user_id", user.id).select("id");
    if (error || !data?.length) return { status: "error", message: "Nepavyko išsaugoti veiklos." };
    refresh();
    return { status: "success", message: `Atnaujinta: ${label}.` };
  }
  const { error } = await supabase.from("activity_logs").insert({ ...row, user_id: user.id, source: "manual" });
  if (error) return { status: "error", message: "Nepavyko išsaugoti veiklos." };
  refresh();
  return { status: "success", message: `Įrašyta: ${label}, ${v.durationMin} min.` };
}

export async function deleteActivity(input: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(input);
  if (!id.success) return { status: "error", message: "Neteisingas įrašas." };
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("activity_logs").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return { status: "error", message: "Nepavyko ištrinti." };
  refresh();
  return { status: "success", message: "Veikla ištrinta." };
}
