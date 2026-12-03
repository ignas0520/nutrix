import { aiProviderName, isAiConfigured } from "@/server/ai";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

/** "missing" | "empty" | "set" — never the value itself. */
const presence = (name: string) => {
  const v = process.env[name];
  if (v === undefined) return "missing";
  return v.trim() ? "set" : "empty";
};

/**
 * Public health check for monitoring and setup. Reports only whether each
 * service is configured and which AI provider is selected — never keys,
 * values or user data.
 */
export function GET() {
  return Response.json(
    {
      ok: true,
      supabase: isSupabaseConfigured(),
      ai: {
        provider: aiProviderName(),
        configured: isAiConfigured(),
        keys: { gemini: presence("GEMINI_API_KEY"), anthropic: presence("ANTHROPIC_API_KEY") },
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
