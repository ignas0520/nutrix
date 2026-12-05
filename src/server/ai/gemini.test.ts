import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@google/genai";
import { ATTEMPT_TIMEOUT_MS, checkBlocked, fastOrder, runWithFallback, toAiError, toGeminiConfig, toGeminiContents } from "./gemini";
import { aiProviderName, getAiProvider, isAiConfigured } from "./index";
import { AiError } from "./provider";

describe("Gemini request mapping", () => {
  it("maps roles and photo parts", () => {
    const c = toGeminiContents([
      { role: "user", content: [{ type: "image", mediaType: "image/jpeg", base64: "AAA" }, { type: "text", text: "Kas čia?" }] },
      { role: "assistant", content: "Ryžiai." },
    ]);
    expect(c).toEqual([
      { role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: "AAA" } }, { text: "Kas čia?" }] },
      { role: "model", parts: [{ text: "Ryžiai." }] },
    ]);
  });

  it("puts the safety prompt in systemInstruction and asks for JSON when a schema is given", () => {
    const cfg = toGeminiConfig({ system: "TAISYKLĖS", messages: [], maxTokens: 4000, jsonSchema: { type: "object" } });
    expect(cfg).toMatchObject({ systemInstruction: "TAISYKLĖS", maxOutputTokens: 8000, responseMimeType: "application/json", responseJsonSchema: { type: "object" } });
    expect(toGeminiConfig({ system: "x", messages: [] }).responseMimeType).toBeUndefined();
  });
});

describe("fast requests", () => {
  it("use low thinking and a smaller output budget", () => {
    const cfg = toGeminiConfig({ system: "x", messages: [], maxTokens: 3000, latency: "fast" });
    expect(cfg.thinkingConfig).toEqual({ thinkingLevel: "LOW" });
    expect(cfg.maxOutputTokens).toBe(4500);
    expect(toGeminiConfig({ system: "x", messages: [], latency: "fast" }, { thinking: false }).thinkingConfig).toBeUndefined();
    expect(toGeminiConfig({ system: "x", messages: [] }).thinkingConfig).toBeUndefined();
  });
  it("try light models right after the main one", () => {
    expect(fastOrder(["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"])).toEqual([
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.7-flash",
      "gemini-3.5-flash",
    ]);
  });
  it("move on immediately when a model is overloaded (no retry wait)", async () => {
    const calls: string[] = [];
    const out = await runWithFallback(["a", "b"], async (m) => {
      calls.push(m);
      if (m === "a") throw new ApiError({ message: "busy", status: 503 });
      return "ok";
    }, { wait: async () => {}, noRetry: true });
    expect(out).toBe("ok");
    expect(calls).toEqual(["a", "b"]);
  });
});

describe("Gemini refusals and errors", () => {
  it("treats blocked prompts and safety stops as refusals", () => {
    expect(() => checkBlocked({ promptFeedback: { blockReason: "SAFETY" } } as never)).toThrow(AiError);
    expect(() => checkBlocked({ candidates: [{ finishReason: "PROHIBITED_CONTENT" }] } as never)).toThrow(/PROHIBITED/);
    expect(() => checkBlocked({ candidates: [{ finishReason: "STOP" }] } as never)).not.toThrow();
  });

  it("maps API errors to user-facing codes", () => {
    expect(toAiError(new ApiError({ message: "quota", status: 429 })).code).toBe("rate_limited");
    expect(toAiError(new ApiError({ message: "API key not valid", status: 400 })).code).toBe("not_configured");
    expect(toAiError(new ApiError({ message: "down", status: 503 })).code).toBe("unavailable");
    expect(toAiError(new TypeError("fetch failed")).code).toBe("unavailable");
  });
});

describe("retry and model fallback", () => {
  const err = (status: number) => new ApiError({ message: `e${status}`, status });
  const noWait = { wait: async () => {} };

  it("retries an overloaded model once, then moves to the next model", async () => {
    const calls: string[] = [];
    const out = await runWithFallback(
      ["a", "b"],
      async (m) => {
        calls.push(m);
        if (m === "a") throw err(503);
        return `ok:${m}`;
      },
      noWait,
    );
    expect(out).toBe("ok:b");
    expect(calls).toEqual(["a", "a", "b"]);
  });

  it("succeeds on the retry when the overload passes", async () => {
    let n = 0;
    const out = await runWithFallback(["a", "b"], async (m) => (n++ === 0 ? Promise.reject(err(503)) : `ok:${m}`), noWait);
    expect(out).toBe("ok:a");
  });

  it("skips a model with no quota or not available, without retrying it", async () => {
    const calls: string[] = [];
    await runWithFallback(["a", "b", "c"], async (m) => {
      calls.push(m);
      if (m === "a") throw err(429);
      if (m === "b") throw err(404);
      return m;
    }, noWait);
    expect(calls).toEqual(["a", "b", "c"]);
  });

  it("stops immediately on a bad key or invalid request", async () => {
    const calls: string[] = [];
    await expect(runWithFallback(["a", "b"], async (m) => {
      calls.push(m);
      throw err(400);
    }, noWait)).rejects.toThrow("e400");
    expect(calls).toEqual(["a"]);
  });

  it("stops starting new attempts once the time budget is used up", async () => {
    let t = 0;
    const calls: string[] = [];
    await expect(
      runWithFallback(
        ["a", "b", "c"],
        async (m) => {
          calls.push(m);
          t += 30_000; // each failed attempt "takes" 30 s
          throw err(503);
        },
        { wait: async () => {}, now: () => t, deadlineMs: 45_000 },
      ),
    ).rejects.toThrow("e503");
    expect(calls).toEqual(["a", "a"]);
  });

  it("moves to the next model when one times out (504 DEADLINE_EXCEEDED or our own timeout)", async () => {
    const calls: string[] = [];
    const timeout = Object.assign(new Error("This operation was aborted"), { name: "TimeoutError" });
    const out = await runWithFallback(
      ["slow", "hung", "fast"],
      async (m) => {
        calls.push(m);
        if (m === "slow") throw err(504);
        if (m === "hung") throw timeout;
        return `ok:${m}`;
      },
      noWait,
    );
    expect(out).toBe("ok:fast");
    expect(calls).toEqual(["slow", "hung", "fast"]); // no retry of a slow model
  });

  it("gives each attempt at most ATTEMPT_TIMEOUT_MS, and the rest of the budget to the next model", async () => {
    let t = 0;
    const budgets: number[] = [];
    await runWithFallback(
      ["a", "b"],
      async (m, timeoutMs) => {
        budgets.push(timeoutMs);
        if (m === "a") {
          t += timeoutMs; // hangs until its timeout
          throw err(504);
        }
        return "ok";
      },
      { wait: async () => {}, now: () => t, deadlineMs: 55_000 },
    );
    expect(budgets).toEqual([ATTEMPT_TIMEOUT_MS, 55_000 - ATTEMPT_TIMEOUT_MS]);
  });

  it("throws the last error when every model is overloaded", async () => {
    await expect(runWithFallback(["a", "b"], async () => Promise.reject(err(503)), noWait)).rejects.toThrow("e503");
  });
});

describe("provider selection", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses AI_PROVIDER when its key is set", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("ANTHROPIC_API_KEY", "a");
    vi.stubEnv("GEMINI_API_KEY", "g");
    expect(aiProviderName()).toBe("gemini");
    expect(getAiProvider().name).toBe("gemini");
  });

  it("falls back to the provider that has a key", () => {
    vi.stubEnv("AI_PROVIDER", "anthropic");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "g");
    expect(aiProviderName()).toBe("gemini");
    expect(isAiConfigured()).toBe(true);
  });

  it("reports not configured when no key exists at all", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(isAiConfigured()).toBe(false);
    expect(() => getAiProvider()).toThrow(AiError);
  });

  it("falls back to whichever key exists when AI_PROVIDER is empty", () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "g");
    expect(aiProviderName()).toBe("gemini");
  });

  it("rejects unknown providers", () => {
    vi.stubEnv("AI_PROVIDER", "other");
    expect(isAiConfigured()).toBe(false);
    expect(() => getAiProvider()).toThrow(AiError);
  });
});
