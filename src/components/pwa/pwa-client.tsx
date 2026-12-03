"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Chrome/Edge/Android install prompt (not part of the TS DOM lib). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// The event can fire before any page that shows an install button mounts,
// so it is kept at module level and exposed through a tiny store.
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function useInstallPrompt(): { canPrompt: boolean; prompt: () => Promise<"accepted" | "dismissed" | null> } {
  const canPrompt = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => deferredPrompt !== null,
    () => false,
  );
  return {
    canPrompt,
    prompt: async () => {
      const ev = deferredPrompt;
      if (!ev) return null;
      deferredPrompt = null;
      emit();
      await ev.prompt();
      return (await ev.userChoice).outcome;
    },
  };
}

/**
 * Mounted once in the root layout: registers the service worker (production
 * only — in dev it would cache Turbopack chunks, so any old one is removed)
 * and captures the install prompt.
 */
export function PwaClient() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      emit();
    };
    const onInstalled = () => {
      deferredPrompt = null;
      emit();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker
          .register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_STAMP ?? "0"}`, { scope: "/", updateViaCache: "none" })
          .catch(() => {
            /* unsupported or blocked (e.g. private mode): the app still works online */
          });
      } else {
        void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
      }
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

type Platform = "standalone" | "ios" | "other";

function detectPlatform(): Platform {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia("(display-mode: standalone)").matches || nav.standalone) return "standalone";
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch points give it away.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "other";
}

/** Where the app is running; null during SSR/hydration. */
export function usePlatform(): Platform | null {
  return useSyncExternalStore(
    () => () => {},
    detectPlatform,
    () => null,
  );
}

const subscribeOnline = (l: () => void) => {
  window.addEventListener("online", l);
  window.addEventListener("offline", l);
  return () => {
    window.removeEventListener("online", l);
    window.removeEventListener("offline", l);
  };
};

/** navigator.onLine as state (true during SSR). */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}
