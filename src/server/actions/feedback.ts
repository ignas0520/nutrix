"use server";

import { z } from "zod";
import { requireUser } from "@/server/auth";
import type { ActionResult } from "./nutrition";

const schema = z.object({
  kind: z.enum(["bug", "idea", "other"]),
  message: z.string().trim().min(3, { error: "Parašykite bent kelis žodžius." }).max(2000, { error: "Per ilgas tekstas (iki 2000 simbolių)." }),
  page: z.string().max(200).optional(),
  userAgent: z.string().max(300).optional(),
});

const PER_DAY = 10;

/** Store a feedback message for the signed-in user (max 10 per day). */
export async function sendFeedback(input: unknown): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Patikrinkite tekstą." };
  const { user, supabase } = await requireUser();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await supabase.from("feedback").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= PER_DAY) return { status: "error", message: "Šiandien jau išsiuntėte daug atsiliepimų – ačiū! Bandykite rytoj." };
  const v = parsed.data;
  const { error } = await supabase.from("feedback").insert({ user_id: user.id, kind: v.kind, message: v.message, page: v.page ?? null, user_agent: v.userAgent ?? null });
  if (error) return { status: "error", message: "Nepavyko išsiųsti. Bandykite dar kartą." };
  return { status: "success", message: "Ačiū! Atsiliepimas išsiųstas." };
}
