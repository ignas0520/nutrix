import "server-only";

/**
 * Provider-independent AI interface. Features (check-in analysis, coach,
 * weekly report) depend only on this; swapping providers means adding an
 * adapter, not touching features.
 */
export type AiImageType = "image/jpeg" | "image/png" | "image/webp";

export type AiContentPart = { type: "text"; text: string } | { type: "image"; mediaType: AiImageType; base64: string };

export interface AiMessage {
  role: "user" | "assistant";
  /** Plain text, or parts (e.g. a photo followed by a question). */
  content: string | AiContentPart[];
}

export interface AiRequest {
  /** Stable instructions (safety rules + task). Kept constant for prompt caching. */
  system: string;
  messages: AiMessage[];
  maxTokens?: number;
  /**
   * JSON Schema the answer must follow (structured output). The text is then
   * a JSON document; callers still validate it (Zod) before use.
   */
  jsonSchema?: Record<string, unknown>;
  /**
   * "fast": short structured tasks the user waits for (food photo, target tips):
   * less model thinking, shorter per-model timeout, faster models sooner.
   */
  latency?: "fast";
}

export interface AiResponse {
  text: string;
  model: string;
}

export type AiErrorCode = "not_configured" | "refused" | "rate_limited" | "unavailable" | "failed";

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface AiStreamHandlers {
  onText: (delta: string) => void;
  /** The provider switched models mid-answer (refusal fallback): discard text shown so far. */
  onReset?: () => void;
}

export interface AiProvider {
  readonly name: string;
  generate(req: AiRequest): Promise<AiResponse>;
  /** Stream the answer; resolves with the complete final text. */
  stream(req: AiRequest, handlers: AiStreamHandlers): Promise<AiResponse>;
}

/** Lithuanian, user-facing explanations for each failure (never fake output). */
export const AI_ERROR_MESSAGES: Record<AiErrorCode, string> = {
  not_configured: "AI dar nesukonfigūruotas (trūksta API rakto serveryje).",
  refused: "AI atsisakė atsakyti į šią užklausą.",
  rate_limited: "Per daug AI užklausų. Bandykite po minutės.",
  unavailable: "AI paslauga laikinai nepasiekiama. Bandykite vėliau.",
  failed: "Nepavyko gauti AI atsakymo.",
};
