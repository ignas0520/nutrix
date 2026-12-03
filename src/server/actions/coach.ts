"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { getMemory } from "@/server/dal/coach";
import { MEMORY_MAX, memoryItemSchema } from "@/lib/coach";
import { uuid } from "@/lib/validation/nutrition";
import type { ActionResult } from "./nutrition";

export async function deleteConversation(conversationId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(conversationId);
  if (!id.success) return { status: "error", message: "Neteisingas pokalbis." };
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("ai_conversations").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return { status: "error", message: "Nepavyko ištrinti pokalbio." };
  revalidatePath("/coach");
  return { status: "success", message: "Pokalbis ištrintas." };
}

/** Add a fact the coach should remember (user-controlled long-term memory). */
export async function addMemory(text: unknown): Promise<ActionResult> {
  const parsed = memoryItemSchema.shape.text.safeParse(text);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Neteisingas tekstas." };
  const { user, supabase } = await requireUser();
  const current = await getMemory();
  if (current.length >= MEMORY_MAX) return { status: "error", message: `Daugiausia ${MEMORY_MAX} įrašų. Ištrinkite seną.` };
  if (current.some((m) => m.text.toLowerCase() === parsed.data.toLowerCase())) return { status: "success", message: "Jau įsiminta." };
  const next = [...current, { id: crypto.randomUUID(), text: parsed.data, createdAt: new Date().toISOString() }];
  const { error } = await supabase.from("user_preferences").update({ ai_memory: next }).eq("user_id", user.id);
  if (error) return { status: "error", message: "Nepavyko išsaugoti." };
  revalidatePath("/coach");
  return { status: "success", message: "Įsiminta." };
}

export async function deleteMemory(memoryId: unknown): Promise<ActionResult> {
  if (typeof memoryId !== "string" || memoryId.length > 64) return { status: "error", message: "Neteisingas įrašas." };
  const { user, supabase } = await requireUser();
  const next = (await getMemory()).filter((m) => m.id !== memoryId);
  const { error } = await supabase.from("user_preferences").update({ ai_memory: next }).eq("user_id", user.id);
  if (error) return { status: "error", message: "Nepavyko ištrinti." };
  revalidatePath("/coach");
  return { status: "success", message: "Pamiršta." };
}
