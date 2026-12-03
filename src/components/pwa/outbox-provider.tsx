"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { entriesToSync, type OutboxDraft, type OutboxEntry, type SyncResult } from "@/lib/outbox";
import { OUTBOX_EVENT, addToOutbox, listOutbox, outboxSupported, putOutboxEntry, rememberUser, removeFromOutbox } from "@/lib/outbox-store";
import { syncOutboxEntry } from "@/server/actions/sync";
import { useOnline } from "./pwa-client";

interface OutboxApi {
  entries: OutboxEntry[];
  online: boolean;
  syncing: boolean;
  enqueue: (draft: OutboxDraft) => Promise<void>;
  flush: () => Promise<void>;
  discard: (id: string) => Promise<void>;
}

const OutboxContext = createContext<OutboxApi | null>(null);

/** Null outside the signed-in app (e.g. /design previews): callers then work online-only. */
export const useOutbox = () => useContext(OutboxContext);

/**
 * Holds the signed-in user's offline outbox. Sends pending entries when the
 * app opens, when the connection returns and when it comes back to the
 * foreground (iOS has no background sync).
 */
export function OutboxProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const router = useRouter();
  const online = useOnline();
  const [entries, setEntries] = useState<OutboxEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (!outboxSupported()) return;
    try {
      setEntries(await listOutbox(userId));
    } catch {
      setEntries([]);
    }
  }, [userId]);

  const flush = useCallback(async () => {
    if (busy.current || !navigator.onLine || !outboxSupported()) return;
    busy.current = true;
    setSyncing(true);
    let synced = 0;
    try {
      for (const e of entriesToSync(await listOutbox(userId), userId)) {
        let res: SyncResult;
        try {
          res = await syncOutboxEntry({ id: e.id, kind: e.kind, date: e.date, createdAt: e.createdAt, payload: e.payload });
        } catch {
          break; // still offline or server unreachable: keep everything for later
        }
        if (res.status === "synced") {
          await removeFromOutbox(e.id);
          synced++;
        } else if (res.status === "rejected") {
          await putOutboxEntry({ ...e, status: "failed", error: res.message });
        } else break;
      }
    } catch {
      /* IndexedDB unavailable */
    } finally {
      busy.current = false;
      setSyncing(false);
    }
    if (synced > 0) {
      toast.success(synced === 1 ? "Neprisijungus įvestas įrašas sinchronizuotas." : `Sinchronizuota įrašų: ${synced}.`);
      router.refresh();
    }
  }, [userId, router]);

  useEffect(() => {
    rememberUser(userId);
    const initial = setTimeout(() => void refresh().then(flush), 0);
    const onChange = () => void refresh();
    const onOnline = () => void flush();
    const onVisible = () => {
      if (document.visibilityState === "visible") void flush();
    };
    window.addEventListener(OUTBOX_EVENT, onChange);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(initial);
      window.removeEventListener(OUTBOX_EVENT, onChange);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, refresh, flush]);

  const api: OutboxApi = {
    entries,
    online,
    syncing,
    enqueue: async (draft) => {
      await addToOutbox(userId, draft);
    },
    flush,
    discard: (id) => removeFromOutbox(id),
  };
  return <OutboxContext.Provider value={api}>{children}</OutboxContext.Provider>;
}
