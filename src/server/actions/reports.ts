"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { getWeekData } from "@/server/dal/analytics";
import { AI_ERROR_MESSAGES, AiError, getAiProvider, isAiConfigured, safetyRules } from "@/server/ai";
import { toVilniusDate, weekStart as mondayOf } from "@/lib/date";
import { agePolicy } from "@/lib/safety/age";
import { WEEKLY_TASK, fallbackReportText, lastCompletedWeek, weekHighlights, weeklyPromptData } from "@/lib/analytics";
import { isoDate } from "@/lib/validation/nutrition";
import type { ActionResult } from "./nutrition";

const THROTTLE_MS = 30_000;

/**
 * Build (or rebuild) the report for a completed Monday–Sunday week. Metrics
 * are always computed from records; the text comes from AI when configured,
 * otherwise from the data-based highlights (clearly marked "be AI").
 */
export async function generateWeeklyReport(weekStartInput?: unknown): Promise<ActionResult<{ weekStart: string }>> {
  const today = toVilniusDate();
  let start = lastCompletedWeek(today).start;
  if (weekStartInput !== undefined) {
    const d = isoDate.safeParse(weekStartInput);
    if (!d.success || mondayOf(d.data) !== d.data) return { status: "error", message: "Neteisinga savaitė." };
    if (d.data > lastCompletedWeek(today).start) return { status: "error", message: "Ataskaitą galima kurti tik pasibaigusiai savaitei." };
    start = d.data;
  }
  const { user, supabase } = await requireUser();
  const existing = await supabase.from("weekly_reports").select("updated_at").eq("user_id", user.id).eq("week_start", start).maybeSingle();
  const last = existing.data?.updated_at as string | undefined;
  if (last && Date.now() - Date.parse(last) < THROTTLE_MS) return { status: "error", message: "Ataskaita ką tik atnaujinta. Palaukite truputį." };

  const { profile } = await getProfile();
  const policy = agePolicy(profile.date_of_birth, today);
  const week = { start, end: new Date(Date.parse(`${start}T12:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10) };
  const data = await getWeekData(start);
  const prevHasData = data.prev.checkinDays + data.prev.stepDays + data.prev.foodDays + data.prev.workouts + data.prev.weighIns > 0;
  const prev = prevHasData ? data.prev : null;
  const highlights = weekHighlights(data.cur, prev);

  let reportMd: string;
  let model: string | null = null;
  let note: string | undefined;
  if (isAiConfigured()) {
    try {
      const res = await getAiProvider().generate({
        system: `${safetyRules({ isMinor: policy.group !== "adult" })}\n\n${WEEKLY_TASK}`,
        messages: [{ role: "user", content: weeklyPromptData({ week, cur: data.cur, prev, exerciseProgress: data.exerciseProgress, weightTrendKg: data.weightTrendKg, age: policy.age }) }],
        maxTokens: 6000,
      });
      reportMd = res.text;
      model = res.model;
    } catch (e) {
      if (!(e instanceof AiError)) console.error("Weekly report AI failed", e);
      reportMd = fallbackReportText(highlights);
      note = `${AI_ERROR_MESSAGES[e instanceof AiError ? e.code : "failed"]} Ataskaita sudaryta be AI.`;
    }
  } else {
    reportMd = fallbackReportText(highlights);
  }

  const { error } = await supabase.from("weekly_reports").upsert(
    {
      user_id: user.id,
      week_start: start,
      metrics: { cur: data.cur, prev, highlights, exerciseProgress: data.exerciseProgress, weightTrendKg: data.weightTrendKg },
      report_md: reportMd,
      model,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,week_start" },
  );
  if (error) return { status: "error", message: "Nepavyko išsaugoti ataskaitos." };
  revalidatePath("/analytics", "layout");
  revalidatePath("/dashboard");
  return { status: "success", message: note ?? "Savaitės ataskaita paruošta.", data: { weekStart: start } };
}
