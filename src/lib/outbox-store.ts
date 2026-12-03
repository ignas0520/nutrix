"use client";

import type { OutboxDraft, OutboxEntry } from "@/lib/outbox";
import { toVilniusDate } from "@/lib/date";

/**
 * Browser-only IndexedDB store for the offline outbox (no library).
 * Every change fires a `nutrix:outbox` window event so all views refresh.
 */
const DB_NAME = "nutrix";
const STORE = "outbox";
export const OUTBOX_EVENT = "nutrix:outbox";
/** Last signed-in user on this device, so the offline page knows whose outbox to use. */
const LAST_USER_KEY = "nutrix:lastUser";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

const changed = () => window.dispatchEvent(new Event(OUTBOX_EVENT));

export const outboxSupported = () => typeof window !== "undefined" && "indexedDB" in window;

export async function listOutbox(userId: string): Promise<OutboxEntry[]> {
  const all = await tx<OutboxEntry[]>("readonly", (s) => s.getAll() as IDBRequest<OutboxEntry[]>);
  return all.filter((e) => e.userId === userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function addToOutbox(userId: string, draft: OutboxDraft): Promise<OutboxEntry> {
  const now = new Date();
  const entry = { ...draft, id: crypto.randomUUID(), userId, date: toVilniusDate(now), createdAt: now.toISOString(), status: "pending" } as OutboxEntry;
  await tx("readwrite", (s) => s.put(entry));
  changed();
  return entry;
}

export async function putOutboxEntry(entry: OutboxEntry): Promise<void> {
  await tx("readwrite", (s) => s.put(entry));
  changed();
}

export async function removeFromOutbox(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
  changed();
}

export function rememberUser(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(LAST_USER_KEY, userId);
    else localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* storage blocked: the offline page will just not offer quick logs */
  }
}

export function lastUser(): string | null {
  try {
    return localStorage.getItem(LAST_USER_KEY);
  } catch {
    return null;
  }
}
