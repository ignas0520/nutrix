"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { toVilniusDate } from "@/lib/date";
import { checkEntryDate, describeEntry, outboxPayloadSchema, type SyncResult } from "@/lib/outbox";

const RETRY: SyncResult = { status: "retry", message: "Nepavyko sinchronizuoti. Bandysime vėliau." };

/**
 * Applies one offline outbox entry. Idempotent, so a retry after a lost
 * response never double-counts:
 * - water: insert keyed by the client id (`on conflict do nothing`);
 * - steps: the day's total is set (upsert per day);
 * - weight: that day's weigh-in is updated, or one is added.
 */
export async function syncOutboxEntry(input: unknown): Promise<SyncResult> {
  const parsed = outboxPayloadSchema.safeParse(input);
  if (!parsed.success) return { status: "rejected", message: parsed.error.issues[0]?.message ?? "Neteisingas įrašas." };
  const e = parsed.data;
  const dateError = checkEntryDate(e.date, toVilniusDate());
  if (dateError) return { status: "rejected", message: dateError };

  const { user, supabase } = await requireUser();
  const uid = user.id;

  if (e.kind === "water") {
    // logged_at: the moment it was logged offline, but never in the future.
    const loggedAt = new Date(Math.min(Date.parse(e.createdAt), Date.now())).toISOString();
    const { error } = await supabase
      .from("water_logs")
      .upsert({ user_id: uid, day: e.date, ml: e.payload.ml, logged_at: loggedAt, client_id: e.id }, { onConflict: "user_id,client_id", ignoreDuplicates: true });
    if (error) return RETRY;
  } else if (e.kind === "steps") {
    const { error } = await supabase
      .from("step_logs")
      .upsert({ user_id: uid, day: e.date, steps: e.payload.steps, source: "manual" }, { onConflict: "user_id,day" });
    if (error) return RETRY;
  } else {
    const existing = await supabase
      .from("body_metrics")
      .select("id")
      .eq("user_id", uid)
      .eq("measured_on", e.date)
      .not("weight_kg", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing.error) return RETRY;
    const { error } = existing.data
      ? await supabase.from("body_metrics").update({ weight_kg: e.payload.weightKg }).eq("id", existing.data.id).eq("user_id", uid)
      : await supabase.from("body_metrics").insert({ user_id: uid, measured_on: e.date, weight_kg: e.payload.weightKg });
    if (error) return RETRY;
    revalidatePath("/progress");
  }

  revalidatePath("/dashboard");
  return { status: "synced", message: describeEntry(e) };
}
