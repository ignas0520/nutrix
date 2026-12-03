import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AiError, type AiMessage, type AiProvider, type AiRequest, type AiResponse, type AiStreamHandlers } from "./provider";

const DEFAULT_MODEL = "claude-opus-5-5";

/**
 * Anthropic adapter (official SDK). Server-side only; the key never reaches
 * the browser. Uses server-side refusal fallbacks so a policy decline on the
 * primary model is retried on a suitable fallback model in the same call.
 */
export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(apiKey: string, model?: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 2, timeout: 120_000 });
    this.model = model || DEFAULT_MODEL;
  }

  private params(req: AiRequest) {
    return {
      model: this.model,
      max_tokens: req.maxTokens ?? 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default" as const,
      output_config: {
        effort: "medium" as const,
        ...(req.jsonSchema ? { format: { type: "json_schema" as const, schema: req.jsonSchema } } : {}),
      },
      // Stable system prompt first, cached; per-user data goes in messages.
      system: [{ type: "text" as const, text: req.system, cache_control: { type: "ephemeral" as const } }],
      messages: req.messages.map((m) => ({ role: m.role, content: toContent(m.content) })),
    };
  }

  async generate(req: AiRequest): Promise<AiResponse> {
    try {
      return finalText(await this.client.beta.messages.create(this.params(req)));
    } catch (error) {
      throw toAiError(error);
    }
  }

  async stream(req: AiRequest, handlers: AiStreamHandlers): Promise<AiResponse> {
    try {
      const stream = this.client.beta.messages.stream(this.params(req));
      for await (const event of stream) {
        if (event.type === "content_block_start" && (event.content_block as { type: string }).type === "fallback") {
          handlers.onReset?.();
        } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          handlers.onText(event.delta.text);
        }
      }
      return finalText(await stream.finalMessage());
    } catch (error) {
      throw toAiError(error);
    }
  }
}

function toContent(content: AiMessage["content"]) {
  if (typeof content === "string") return content;
  return content.map((p) =>
    p.type === "text"
      ? { type: "text" as const, text: p.text }
      : { type: "image" as const, source: { type: "base64" as const, media_type: p.mediaType, data: p.base64 } },
  );
}

/** Text of the model that actually answered: blocks after the last fallback switch. */
function finalText(response: Anthropic.Beta.BetaMessage): AiResponse {
  if (response.stop_reason === "refusal") throw new AiError("refused", response.stop_details?.category ?? "refusal");
  const blocks = response.content;
  let start = 0;
  blocks.forEach((b, i) => {
    if ((b as { type: string }).type === "fallback") start = i + 1;
  });
  const text = blocks
    .slice(start)
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("\n")
    .trim();
  if (!text) throw new AiError("failed", `empty response (${response.stop_reason})`);
  return { text, model: response.model };
}

function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Anthropic.RateLimitError) return new AiError("rate_limited", "rate limited");
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiError("not_configured", "authentication failed");
  }
  if (error instanceof Anthropic.APIConnectionError) return new AiError("unavailable", "connection failed");
  if (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500) return new AiError("unavailable", `status ${error.status}`);
  return new AiError("failed", error instanceof Error ? error.message : "unknown error");
}
