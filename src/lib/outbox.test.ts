import { describe, expect, it } from "vitest";
import { checkEntryDate, describeEntry, entriesToSync, isNetworkError, outboxPayloadSchema, parseDraft, type OutboxEntry } from "./outbox";

const entry = (over: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id: "3f0c2a8e-1b2c-4d5e-8f90-123456789abc",
  userId: "u1",
  date: "2026-11-29",
  createdAt: "2026-11-29T08:00:00.000Z",
  status: "pending",
  kind: "water",
  payload: { ml: 250 },
  ...over,
} as OutboxEntry);

describe("parseDraft", () => {
  it("accepts Lithuanian decimal input and rounds weight", () => {
    expect(parseDraft("weight", { weightKg: "72,456" })).toEqual({ ok: true, draft: { kind: "weight", payload: { weightKg: 72.46 } } });
  });
  it("returns the schema message for invalid values", () => {
    const r = parseDraft("water", { ml: "0" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/1 ir 3000/);
  });
});

describe("outboxPayloadSchema", () => {
  it("validates a stored entry and ignores device-only fields", () => {
    const res = outboxPayloadSchema.safeParse(entry({ kind: "steps", payload: { steps: 8000 } }));
    expect(res.success).toBe(true);
  });
  it("rejects a payload that does not match its kind", () => {
    expect(outboxPayloadSchema.safeParse(entry({ kind: "weight", payload: { ml: 250 } } as never)).success).toBe(false);
  });
  it("rejects a non-uuid id", () => {
    expect(outboxPayloadSchema.safeParse(entry({ id: "x" })).success).toBe(false);
  });
});

describe("checkEntryDate", () => {
  it("allows today and up to 7 days back", () => {
    expect(checkEntryDate("2026-11-29", "2026-11-29")).toBeNull();
    expect(checkEntryDate("2026-11-22", "2026-11-29")).toBeNull();
  });
  it("refuses future and older dates", () => {
    expect(checkEntryDate("2026-11-30", "2026-11-29")).toMatch(/ateityje/);
    expect(checkEntryDate("2026-11-21", "2026-11-29")).toMatch(/senesnis/);
  });
});

describe("entriesToSync", () => {
  it("keeps only this user's pending entries, oldest first", () => {
    const list = [
      entry({ id: "b", createdAt: "2026-11-29T09:00:00.000Z" }),
      entry({ id: "a", createdAt: "2026-11-29T07:00:00.000Z" }),
      entry({ id: "other", userId: "u2" }),
      entry({ id: "failed", status: "failed" }),
    ];
    expect(entriesToSync(list, "u1").map((e) => e.id)).toEqual(["a", "b"]);
  });
});

describe("helpers", () => {
  it("describes entries in Lithuanian", () => {
    expect(describeEntry({ kind: "steps", payload: { steps: 12000 } })).toMatch(/^Žingsniai: 12\s000$/);
  });
  it("recognises fetch failures as network errors", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new TypeError("Load failed"))).toBe(true);
    expect(isNetworkError(new Error("Failed to fetch"))).toBe(false);
    expect(isNetworkError(new TypeError("x is undefined"))).toBe(false);
  });
});
