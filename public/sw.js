/* NUTRIX service worker — deliberately small.
 *
 * - Pages and data always come from the network (they are per-user and must
 *   be fresh). Per-user HTML is never cached, so nothing private stays in
 *   the cache after signing out.
 * - If a page navigation fails (offline), the cached /offline page is shown;
 *   it can queue quick logs in the IndexedDB outbox.
 * - Build assets (/_next/static, immutable) and icons are cache-first.
 *
 * Registered as /sw.js?v=<build>; a new build installs a fresh cache.
 */
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = `nutrix-${VERSION}`;
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE);
      // Also cache the scripts/styles the offline page needs to run.
      const res = await cache.match(OFFLINE_URL);
      if (res) {
        const html = await res.text();
        const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);
        await cache.addAll([...new Set(assets)]);
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("nutrix-") && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || new Response("Neprisijungta", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone());
        }
        return res;
      })(),
    );
  }
  // Everything else (RSC payloads, API, Supabase, server actions): network only.
});
