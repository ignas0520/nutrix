"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * In-app replacement for window.confirm (which on an installed iPhone app shows
 * the site address and looks foreign). Call `confirmDialog()` from any client
 * code; one <ConfirmHost /> in the root layout renders it.
 */
export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  current?.resolve(false); // a new question replaces an unanswered one
  return new Promise((resolve) => {
    current = { ...opts, resolve };
    emit();
  });
}

function answer(ok: boolean) {
  const c = current;
  current = null;
  emit();
  c?.resolve(ok);
}

export function ConfirmHost() {
  const c = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
  return (
    <Dialog open={c !== null} onOpenChange={(o) => !o && answer(false)}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm" showCloseButton={false}>
        {c ? (
          <>
            <DialogHeader>
              <DialogTitle>{c.title}</DialogTitle>
              {c.body ? <DialogDescription>{c.body}</DialogDescription> : null}
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button variant="secondary" size="lg" onClick={() => answer(false)} autoFocus>
                {c.cancelLabel ?? "Atšaukti"}
              </Button>
              <Button variant={c.destructive ? "destructive" : "default"} size="lg" onClick={() => answer(true)}>
                {c.confirmLabel ?? "Gerai"}
              </Button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
