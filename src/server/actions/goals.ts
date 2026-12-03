"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { weeklyGoalsSchema } from "@/lib/goals";
import { reminderSettingsSchema } from "@/lib/reminders";
import type { ActionResult } from "./nutrition";

async function savePref(column: "weekly_goals" | "reminders", value: unknown): Promise<boolean> {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.from("user_preferences").update({ [column]: value }).eq("user_id", user.id).select("user_id");
  if (!error && data?.length) return true;
  // Older accounts might have no preferences row yet.
  const ins = await supabase.from("user_preferences").upsert({ user_id: user.id, [column]: value }, { onConflict: "user_id" });
  return !ins.error;
}

export async function saveWeeklyGoals(input: unknown): Promise<ActionResult> {
  const parsed = weeklyGoalsSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Patikrinkite tikslus." };
  if (!(await savePref("weekly_goals", parsed.data))) return { status: "error", message: "Nepavyko išsaugoti tikslų." };
  revalidatePath("/dashboard");
  revalidatePath("/achievements");
  return { status: "success", message: parsed.data.enabled ? "Savaitės tikslai išsaugoti." : "Savaitės tikslai išjungti." };
}

export async function saveReminders(input: unknown): Promise<ActionResult> {
  const parsed = reminderSettingsSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Patikrinkite priminimus." };
  if (!(await savePref("reminders", parsed.data))) return { status: "error", message: "Nepavyko išsaugoti priminimų." };
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { status: "success", message: parsed.data.enabled ? "Priminimai išsaugoti." : "Visi priminimai išjungti." };
}
