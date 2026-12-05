import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel, type Content, type GenerateContentConfig, type GenerateContentResponse } from "@google/genai";
import { AiError, type AiMessage, type AiProvider, type AiRequest, type AiResponse, type AiStreamHandlers } from "./provider";

/** Override with GEMINI_MODEL. */
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
/** Tried in order when the main model is overloaded or unavailable. Override with GEMINI_FALLBACK_MODELS (comma-separated). */
export const DEFAULT_GEMINI_FALLBACKS = ["gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
/** No new attempt starts after this long, so the user gets an answer or a clear error quickly. */
export const FALLBACK_DEADLINE_MS = 55_000;
/**
 * One model may take at most this long (non-streaming calls). A model that hangs
 * (seen: 89 s, then 504 DEADLINE_EXCEEDED) must not use up the whole budget —
 * the next, faster model gets the rest.
 */
export const ATTEMPT_TIMEOUT_MS = 28_000;
/** Per-model cap for latency: "fast" requests. */
export const FAST_ATTEMPT_TIMEOUT_MS = 18_000;

/** Fast requests try the main model, then the light models (quick, rarely overloaded), then the rest. */
export function fastOrder(models: readonly string[]): string[] {
  const [main, ...rest] = models;
  const lite = rest.filter((m) => /lite/i.test(m));
  return [...new Set([main!, ...lite, ...rest.filter((m) => !/lite/i.test(m))].filter(Boolean))];
}

/** Client-side timeout / abort (our AbortSignal fired) — not an API error. */
export function isTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || error.name === "TimeoutError" || /aborted|timed? ?out|deadline/i.test(error.message);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What to do after a failed attempt: retry the same model, move to the next one, or give up. */
export function nextStep(error: unknown): "retry" | "next" | "stop" {
  if (!(error instanceof ApiError)) return isTimeout(error) ? "next" : "stop";
  if (error.status === 504 || error.status === 408) return "next"; // this model is too slow right now: try a faster one
  if (error.status === 503 || error.status === 500 || error.status === 502) return "retry"; // overloaded / transient
  if (error.status === 429 || error.status === 404) return "next"; // this model's quota used up / not available to this key
  return "stop";
}

/**
 * Runs `attempt` on each model in turn: a transient error is retried once on the
 * same model, quota/availability errors move on to the next model, anything else
 * (bad key, refusal, invalid request) stops immediately. Throws the last error.
 */
export async function runWithFallback<T>(
  models: string[],
  attempt: (model: string, timeoutMs: number) => Promise<T>,
  opts: { wait?: (ms: number) => Promise<void>; log?: (msg: string) => void; deadlineMs?: number; now?: () => number; attemptMs?: number; noRetry?: boolean } = {},
): Promise<T> {
  const wait = opts.wait ?? sleep;
  const now = opts.now ?? Date.now;
  const stopAt = now() + (opts.deadlineMs ?? FALLBACK_DEADLINE_MS);
  let lastError: unknown = new AiError("unavailable", "no model to try");
  for (const model of models) {
    for (let tryNo = 0; tryNo < 2; tryNo++) {
      if (now() >= stopAt) {
        opts.log?.("[ai:gemini] time budget used up, giving up");
        throw lastError;
      }
      try {
        // Leave at least 8 s so a last, fast model can still answer.
        const started = now();
        const out = await attempt(model, Math.max(8_000, Math.min(opts.attemptMs ?? ATTEMPT_TIMEOUT_MS, stopAt - now())));
        opts.log?.(`[ai:gemini] ${model} ok in ${now() - started} ms`);
        return out;
      } catch (error) {
        lastError = error;
        const step = nextStep(error);
        opts.log?.(`[ai:gemini] ${model} failed (${error instanceof ApiError ? error.status : "error"}) → ${step}`);
        if (step === "stop") throw error;
        if (step === "next" || opts.noRetry) break;
        if (tryNo === 0) await wait(800);
      }
    }
  }
  throw lastError;
}

/**
 * Google Gemini adapter (official @google/genai SDK, Gemini Developer API key
 * from Google AI Studio). Server-side only; the key never reaches the browser.
 */
export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  private readonly client: GoogleGenAI;
  private readonly models: string[];

  constructor(apiKey: string, model?: string, fallbacks: string[] = DEFAULT_GEMINI_FALLBACKS) {
    // The SDK retries 5× with up to 60 s waits by default; retries are handled by
    // runWithFallback instead, so the user never waits minutes. Hard cap per request.
    this.client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 90_000, retryOptions: { attempts: 1 } } });
    this.models = [...new Set([model || DEFAULT_GEMINI_MODEL, ...fallbacks].filter(Boolean))];
  }

  async generate(req: AiRequest): Promise<AiResponse> {
    const fast = req.latency === "fast";
    try {
      return await runWithFallback(
        fast ? fastOrder(this.models) : this.models,
        async (model, timeoutMs) => {
          const signal = AbortSignal.timeout(timeoutMs);
          const call = (withThinking: boolean) =>
            this.client.models.generateContent({
              model,
              contents: toGeminiContents(req.messages),
              config: { ...toGeminiConfig(req, { thinking: withThinking }), abortSignal: signal },
            });
          let res: GenerateContentResponse;
          try {
            res = await call(true);
          } catch (e) {
            // A model that doesn't accept the thinking setting: same model, default thinking.
            // (Any 400 in fast mode: the setting is the only extra we send; a real bad request fails again and stops.)
            if (fast && e instanceof ApiError && e.status === 400) res = await call(false);
            else throw e;
          }
          return { text: finalText(res), model: res.modelVersion ?? model };
        },
        fast ? { log: console.warn, attemptMs: FAST_ATTEMPT_TIMEOUT_MS, noRetry: true } : { log: console.warn },
      );
    } catch (error) {
      throw toAiError(error);
    }
  }

  async stream(req: AiRequest, handlers: AiStreamHandlers): Promise<AiResponse> {
    let shown = false; // text already sent to the user from a failed attempt
    try {
      return await runWithFallback(
        this.models,
        async (model) => {
          if (shown) {
            handlers.onReset?.(); // a new attempt starts: discard the partial answer on screen
            shown = false;
          }
          const stream = await this.client.models.generateContentStream({ model, contents: toGeminiContents(req.messages), config: toGeminiConfig(req) });
          let text = "";
          let last: GenerateContentResponse | null = null;
          let modelVersion: string | undefined;
          for await (const chunk of stream) {
            last = chunk;
            modelVersion ??= chunk.modelVersion;
            checkBlocked(chunk);
            const delta = chunk.text;
            if (delta) {
              text += delta;
              shown = true;
              handlers.onText(delta);
            }
          }
          if (last) checkBlocked(last);
          if (!text.trim()) throw new AiError("failed", `empty response (${last?.candidates?.[0]?.finishReason ?? "no candidates"})`);
          return { text: text.trim(), model: modelVersion ?? model };
        },
        { log: console.warn },
      );
    } catch (error) {
      throw toAiError(error);
    }
  }
}

/** Our provider-neutral messages → Gemini contents ("assistant" is "model" there). */
export function toGeminiContents(messages: AiMessage[]): Content[] {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts:
      typeof m.content === "string"
        ? [{ text: m.content }]
        : m.content.map((p) => (p.type === "text" ? { text: p.text } : { inlineData: { mimeType: p.mediaType, data: p.base64 } })),
  }));
}

export function toGeminiConfig(req: AiRequest, opts: { thinking?: boolean } = {}): GenerateContentConfig {
  const fast = req.latency === "fast" && opts.thinking !== false;
  return {
    systemInstruction: req.system,
    // Thinking models spend part of the output budget on reasoning; leave headroom for the answer.
    maxOutputTokens: (req.maxTokens ?? 8000) + (fast ? 1500 : 4000),
    ...(req.jsonSchema ? { responseMimeType: "application/json", responseJsonSchema: req.jsonSchema } : {}),
    // Low thinking: these answers are short JSON; long thinking is what made models time out.
    ...(fast ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
  };
}

const REFUSAL_FINISH = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY", "IMAGE_PROHIBITED_CONTENT", "RECITATION"]);

/** Throws AiError("refused") when the prompt or the answer was blocked by the provider. */
export function checkBlocked(res: Pick<GenerateContentResponse, "promptFeedback" | "candidates">): void {
  const block = res.promptFeedback?.blockReason;
  if (block) throw new AiError("refused", String(block));
  const finish = res.candidates?.[0]?.finishReason;
  if (finish && REFUSAL_FINISH.has(String(finish))) throw new AiError("refused", String(finish));
}

function finalText(res: GenerateContentResponse): string {
  checkBlocked(res);
  const text = res.text?.trim();
  if (!text) throw new AiError("failed", `empty response (${res.candidates?.[0]?.finishReason ?? "no candidates"})`);
  return text;
}

export function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  // Server log for diagnosis: provider status + message only (no key, no user content).
  const detail = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 400) : String(error).slice(0, 200);
  console.warn(`[ai:gemini] ${error instanceof ApiError ? error.status : (error as Error)?.name ?? "error"}: ${detail}`);
  if (error instanceof ApiError) {
    if (error.status === 429) return new AiError("rate_limited", "rate limited");
    if (error.status === 401 || error.status === 403) return new AiError("not_configured", "authentication failed");
    // An invalid key is reported as 400 by the Gemini API.
    if (error.status === 400 && /api key/i.test(error.message)) return new AiError("not_configured", "invalid API key");
    if (error.status >= 500) return new AiError("unavailable", `status ${error.status}`);
    return new AiError("failed", `status ${error.status}`);
  }
  if (error instanceof TypeError && /fetch|network/i.test(error.message)) return new AiError("unavailable", "connection failed");
  return new AiError("failed", error instanceof Error ? error.message : "unknown error");
}
