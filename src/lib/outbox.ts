import { z } from "zod";
import { addDays } from "@/lib/date";
import { formatNumber } from "@/i18n";
import { stepsSchema, waterSchema, weightSchema } from "@/lib/validation/logs";

/**
 * Offline outbox: quick logs (water, steps, weight) made without a connection
 * are kept on the device (IndexedDB) and sent when the app is online again.
 * Each entry keeps the Vilnius day it was logged for, so syncing tomorrow
 * still records it on the right day.
 */

export const OUTBOX_KINDS = ["water", "steps", "weight"] as const;
export type OutboxKind = (typeof OUTBOX_KINDS)[number];

/** Entries older than this are not synced automatically (the user decides). */
export const OUTBOX_MAX_AGE_DAYS = 7;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const base = {
  id: z.uuid(),
  date: isoDate,
  createdAt: z.iso.datetime({ offset: true }),
};

export const outboxPayloadSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("water"), payload: waterSchema }),
  z.object({ ...base, kind: z.literal("steps"), payload: stepsSchema }),
  z.object({ ...base, kind: z.literal("weight"), payload: weightSchema }),
]);
export type OutboxPayload = z.infer<typeof outboxPayloadSchema>;

export type OutboxDraft =
  | { kind: "water"; payload: { ml: number } }
  | { kind: "steps"; payload: { steps: number } }
  | { kind: "weight"; payload: { weightKg: number } };

export type OutboxEntry = OutboxDraft & {
  id: string;
  /** Owner on this device; entries are only ever synced for this user. */
  userId: string;
  date: string;
  createdAt: string;
  status: "pending" | "failed";
  /** Why the server refused it (status "failed"). */
  error?: string;
};

export type SyncResult =
  | { status: "synced"; message: string }
  /** The server refused the entry for good (invalid, too old). Keep it visible so the user can discard it. */
  | { status: "rejected"; message: string }
  /** Temporary problem (network, server); try again later. */
  | { status: "retry"; message: string };

/** Parse and validate typed draft values before they go into the outbox. */
export function parseDraft(kind: OutboxKind, raw: unknown): { ok: true; draft: OutboxDraft } | { ok: false; error: string } {
  const schema = kind === "water" ? waterSchema : kind === "steps" ? stepsSchema : weightSchema;
  const res = schema.safeParse(raw);
  if (!res.success) return { ok: false, error: res.error.issues[0]?.message ?? "Neteisinga reikšmė." };
  return { ok: true, draft: { kind, payload: res.data } as OutboxDraft };
}

/** Server-side guard for the day an offline entry claims. */
export function checkEntryDate(date: string, today: string): string | null {
  if (date > today) return "Data ateityje.";
  if (date < addDays(today, -OUTBOX_MAX_AGE_DAYS)) return `Įrašas senesnis nei ${OUTBOX_MAX_AGE_DAYS} d. – įveskite jį rankiniu būdu.`;
  return null;
}

/** Short Lithuanian label for lists and toasts. */
export function describeEntry(e: OutboxDraft): string {
  switch (e.kind) {
    case "water":
      return `Vanduo +${formatNumber(e.payload.ml)} ml`;
    case "steps":
      return `Žingsniai: ${formatNumber(e.payload.steps)}`;
    case "weight":
      return `Svoris: ${formatNumber(e.payload.weightKg)} kg`;
  }
}

/** Entries to send now, oldest first, only for the signed-in user. */
export function entriesToSync(entries: OutboxEntry[], userId: string): OutboxEntry[] {
  return entries
    .filter((e) => e.userId === userId && e.status === "pending")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * A server action that could not reach the server rejects with a TypeError
 * ("Failed to fetch" / "Load failed" on Safari / "NetworkError…" in Firefox).
 */
export function isNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "TypeError" && /fetch|network|load failed/i.test(err.message);
}
