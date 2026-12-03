import type { NextConfig } from "next";

// Changes on every build; the service worker is registered as /sw.js?v=<this>
// so each deploy installs a fresh cache (sw.js itself never changes bytes).
const BUILD_STAMP = String(Date.now());

// cacheComponents is intentionally disabled: nearly every NUTRIX screen is
// per-user and reads the Supabase session cookie at request time.
// See docs/ARCHITECTURE.md ("Key decisions").
const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_STAMP: BUILD_STAMP },
  experimental: {
    // Keep visited screens in the client cache for 30 s so switching tabs back and
    // forth is instant. Every server action that revalidates (all our mutations)
    // clears this cache, so saved changes still show immediately.
    staleTimes: { dynamic: 30 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Camera is used by the barcode scanner (same origin only).
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
