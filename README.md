# NUTRIX

**Tavo mityba. Tavo treniruotės. Tavo progresas.**
A personal nutrition, activity, training, recovery and AI-coaching app (Lithuanian UI, Europe/Vilnius), built as one responsive Next.js app that installs as an iPhone PWA.

Architecture, schema, milestones, security and limitations: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Status

| Stage | State |
|---|---|
| 1. Foundations: project, schema + RLS, Supabase clients, proxy, calculation libraries, tests | ✅ done |
| 2. Design system + app shell: tokens, shadcn/ui, NUTRIX components, sidebar / bottom nav, i18n, `/design` gallery (dev only) | ✅ done |
| 3. Authentication: register, login, logout, password reset, email-link callback, protected routes; Supabase project migrated + seeded | ✅ done |
| 4. Onboarding (5-step wizard) + editable profile in Settings, age rules (min 14, under-18 safety), first weigh-in | ✅ done |
| 5. Dashboard from real records (nutrition, activity, steps, water, weight + 7-day average, check-ins, recovery) and working quick logs for water, steps and weight | ✅ done |
| 6. Nutrition: diary by day and meal, accent-insensitive food search, manual foods (raw/cooked), favourites, recent foods, saved meals, copy from yesterday, recipes with per-serving logging | ✅ done |
| 7. Barcode scanner: camera (native BarcodeDetector or ZXing), GTIN check digit, Open Food Facts v3 lookup, editable confirmation, personal copies, manual entry and fallbacks | ✅ done |
| 8. Activity: steps for any day (editable), PE quick-entry, activities with intensity and step-overlap question, 14-day chart, energy context (adults: ranges; under 18: activity guidance only) | ✅ done |
| 9. Workouts: logger with sets/kg/reps/RIR, previous performance, live progress, rest timer, templates, history, exercise library + custom exercises, PRs, summary | ✅ done |
| 10. Body progress: weight with 7-day trend, weekly averages, measurements (standard + custom) with charts, 7/30/90/all ranges, private progress photos with comparison | ✅ done |
| 11. Morning & evening check-ins: one per day, editable, skippable questions, data-based insights, AI analysis/reflection (when `ANTHROPIC_API_KEY` is set), provider-independent AI layer | ✅ done |
| 12. AI coach: streaming chat with stored conversations, fresh data context every turn, quick actions, user-managed memory, rate limits, safe Markdown rendering | ✅ done |
| 13. Analytics (7/30/90 days: nutrition, steps, sleep, energy, training volume, weight trend; unlogged days are gaps, not zeros) + weekly reports for completed Mon–Sun weeks (AI text when `ANTHROPIC_API_KEY` is set, otherwise a data-only summary; generated on demand, dashboard prompts when last week's is missing — no scheduler) | ✅ done |
| 14. PWA: manifest + icons, iPhone home-screen support, service worker (offline page, cached build assets; personal pages are never cached), offline outbox for water/steps/weight that syncs when back online, install button / iPhone install steps in Settings and on the dashboard | ✅ done |

| + AI food photo: take or pick a photo → AI suggests foods, portions and per-100 g values (labelled estimates, confidence per item, optional catalogue match) → user edits and confirms before anything is logged; photo is not stored; 40 photos/day | ✅ done (needs `ANTHROPIC_API_KEY`) |

| + Libraries: 88 built-in gym exercises (LT + EN names, muscle group incl. biceps/triceps/glutes/calves, equipment, type, instructions) · shared foods from USDA FoodData Central and Open Food Facts with source shown, Lithuanian-inflection-aware search | ✅ done |

### Food library data
Shared foods are generated, never typed by hand:
```
USDA_API_KEY=<optional> node scripts/build-food-seed.mjs supabase/migrations/<timestamp>_food_library_2.sql <cache-dir>
```
USDA (public domain) for generic raw/cooked foods, Open Food Facts (ODbL) for Lithuanian packaged products. The script prints what it imported and what it skipped (incomplete data, energy not matching macros, rate limits). Without `USDA_API_KEY` the demo key allows ~10 requests/hour — get a free key at api.data.gov.

### Deployment (Vercel)
Production: **https://nutrix-chi.vercel.app** (project `nutrix`, linked in `.vercel/`). Redeploy with `npx vercel deploy --prod`. `.vercelignore` keeps `.env*` and local build output out of the upload.
Production env vars set in Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `AI_PROVIDER`, `OFF_USER_AGENT`. To enable AI, add a key for one provider and redeploy (run in this folder): `npx vercel env add GEMINI_API_KEY production` (Google AI Studio) or `ANTHROPIC_API_KEY`. The app uses `AI_PROVIDER`, or whichever provider has a key.
Supabase → Authentication → URL Configuration must list the production URL (Site URL `https://nutrix-chi.vercel.app`, Redirect URL `https://nutrix-chi.vercel.app/**`) or email confirmation/reset links point to localhost.

### Installing on iPhone
Open the deployed HTTPS site in **Safari** → Share → „Į pradžios ekraną“ (Add to Home Screen) → Pridėti. The service worker only registers in production builds (`npm run build && npm start`); in `npm run dev` any old one is removed. Icons are generated from one SVG with `node scripts/generate-icons.mjs`.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn-style UI · Supabase (Postgres, Auth, Storage) · Zod · Recharts · Open Food Facts API v3 · server-side AI (provider-independent) · Vitest + PGlite.

## Setup

Requirements: Node 20.9+ (tested on 24), npm, a Supabase project **or** Docker for a local Supabase stack.

```bash
npm install
cp .env.example .env.local     # fill in values (see below)
```

### Supabase

Hosted project:

```bash
npx supabase login
npx supabase link --project-ref <your-ref>
npx supabase db push            # applies supabase/migrations
# optional: load the exercise library + generic foods
psql "$DATABASE_URL" -f supabase/seed.sql
```

Local (needs Docker):

```bash
npx supabase start              # prints URL + anon key for .env.local
npx supabase db reset           # applies migrations + seed.sql
npm run db:types                # regenerate src/types/database.ts (local stack)
```

In the Supabase dashboard → **Authentication → URL Configuration**:
- **Site URL**: your app URL (`http://localhost:3000` in development).
- **Redirect URLs**: add `http://localhost:3000/**` and your production URL with `/**`.
Without this, confirmation and password-reset emails link to the wrong place.

Email links must be opened in the same browser that requested them (PKCE). Supabase's built-in mailer is rate-limited (a few emails per hour); configure custom SMTP under Authentication → Emails for real use.

### Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Supabase client (RLS-protected) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | scheduled jobs; bypasses RLS |
| `AI_PROVIDER`, `ANTHROPIC_API_KEY`, `AI_MODEL` | server only | AI coach and estimates |
| `OFF_USER_AGENT` | server only | Open Food Facts asks for an identifying User-Agent |
| `CRON_SECRET` | server only | protects the weekly-report endpoint |

If Supabase is not configured, every route redirects to `/setup`, which says what is missing. AI features will show "not configured" rather than fake output.

## Scripts

```bash
npm run dev         # dev server
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # unit tests + RLS integration tests
npm run check       # all three
npm run build
```

### Testing the scanner on an iPhone

Browsers only allow the camera on HTTPS or `localhost`. To test from a phone on the same Wi-Fi:

```bash
npm run dev:https     # self-signed certificate, listens on your LAN IP
```

Open `https://<your-computer-ip>:3000` on the phone and accept the certificate warning. Add that origin to Supabase redirect URLs too.

`RUN_NETWORK_TESTS=1 npx vitest run tests/integration/off-live.test.ts` checks the live Open Food Facts API (skipped by default).

### About the database tests

`tests/integration` runs the **real migration** in PGlite (Postgres compiled to WASM) with a thin stub of Supabase's `auth`/`storage` schemas, then checks RLS as two different users. No Docker needed. It is not a full Supabase emulation: before a release, also run the app against `supabase start`.

## Data and licensing

Product data from [Open Food Facts](https://world.openfoodfacts.org) is available under the Open Database License (ODbL); product images under CC BY-SA. The app shows attribution wherever OFF data appears.

## Health and safety

NUTRIX does not diagnose or treat medical conditions. Energy figures are estimates shown as ranges. For users under 18 the app does not set calorie deficits or limits, and it recommends qualified professional guidance for individual weight goals.
