import { z } from "zod";
import { createClient } from "@/server/supabase/server";
import { getCoachData } from "@/server/dal/coach";
import { AI_ERROR_MESSAGES, AiError, getAiProvider, isAiConfigured, safetyRules, type AiMessage } from "@/server/ai";
import { COACH_TASK, contextSnapshot, formatCoachContext, rateLimitCheck, type CoachEvent } from "@/lib/coach";
import { toVilniusDate } from "@/lib/date";

const bodySchema = z.object({
  conversationId: z.uuid().optional(),
  message: z.string().trim().min(1, { error: "Parašykite klausimą." }).max(4000, { error: "Klausimas per ilgas (iki 4000 simbolių)." }),
});

const HISTORY_LIMIT = 20;

const json = (status: number, message: string) => Response.json({ error: message }, { status });

/**
 * Coach chat turn. Streams NDJSON events (see CoachEvent). The user's data is
 * rebuilt from the database on every turn and sent with the newest question,
 * so answers always reflect current records; history stores only the text.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json(401, "Prisijunkite iš naujo.");
  const userId = auth.user.id;

  let body: z.infer<typeof bodySchema>;
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? "Neteisinga užklausa.");
    body = parsed.data;
  } catch {
    return json(400, "Neteisinga užklausa.");
  }
  if (!isAiConfigured()) return json(503, AI_ERROR_MESSAGES.not_configured);

  // Rate limit on the user's own recent messages
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const recent = await supabase.from("ai_messages").select("created_at").eq("user_id", userId).eq("role", "user").gte("created_at", since);
  const limit = rateLimitCheck((recent.data ?? []).map((r) => Date.parse(r.created_at as string)), Date.now());
  if (!limit.ok) return json(429, limit.reason === "minute" ? "Per daug klausimų per minutę. Palaukite truputį." : "Pasiekėte dienos klausimų limitą. Pabandykite rytoj.");

  // Conversation: existing (owned) or new
  let conversationId = body.conversationId;
  if (conversationId) {
    const own = await supabase.from("ai_conversations").select("id").eq("id", conversationId).eq("user_id", userId).maybeSingle();
    if (!own.data) return json(404, "Pokalbis nerastas.");
  } else {
    const title = body.message.replace(/\s+/g, " ").slice(0, 60) + (body.message.length > 60 ? "…" : "");
    const created = await supabase.from("ai_conversations").insert({ user_id: userId, title }).select("id").single();
    if (created.error) return json(500, "Nepavyko sukurti pokalbio.");
    conversationId = created.data.id as string;
  }

  const history = await supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  const prior = ((history.data ?? []) as AiMessage[]).reverse();

  const saved = await supabase.from("ai_messages").insert({ user_id: userId, conversation_id: conversationId, role: "user", content: body.message });
  if (saved.error) return json(500, "Nepavyko išsaugoti klausimo.");

  const today = toVilniusDate();
  const { data, isMinor } = await getCoachData(today);
  const messages: AiMessage[] = [...prior, { role: "user", content: `${formatCoachContext(data)}\n\nKLAUSIMAS:\n<vartotojo_tekstas>${body.message}</vartotojo_tekstas>` }];
  // The API needs the first message to be from the user.
  while (messages.length && messages[0]!.role !== "user") messages.shift();

  const encoder = new TextEncoder();
  const convId = conversationId;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: CoachEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      send({ type: "meta", conversationId: convId });
      // Keep-alive while the provider retries or thinks: an empty line (ignored by the
      // client parser) stops mobile browsers from dropping an idle connection ("Load failed").
      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode("\n"));
        } catch {
          /* stream already closed */
        }
      }, 8000);
      try {
        const ai = getAiProvider();
        const res = await ai.stream(
          { system: `${safetyRules({ isMinor })}\n\n${COACH_TASK}`, messages, maxTokens: 16000 },
          { onText: (text) => send({ type: "delta", text }), onReset: () => send({ type: "reset" }) },
        );
        const inserted = await supabase
          .from("ai_messages")
          .insert({ user_id: userId, conversation_id: convId, role: "assistant", content: res.text.slice(0, 40000), model: res.model, context_snapshot: contextSnapshot(data) })
          .select("id")
          .single();
        await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId).eq("user_id", userId);
        send({ type: "done", messageId: (inserted.data?.id as string | undefined) ?? "" });
      } catch (e) {
        if (!(e instanceof AiError)) console.error("Coach stream failed", e);
        send({ type: "error", message: AI_ERROR_MESSAGES[e instanceof AiError ? e.code : "failed"] });
      } finally {
        clearInterval(keepAlive);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
