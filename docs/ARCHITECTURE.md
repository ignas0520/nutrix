# NUTRIX — Technical Architecture

> Your nutrition. Your training. Your progress.

## 1. Technical architecture

```
┌────────────────────────── Browser / iPhone PWA ──────────────────────────┐
│ Next.js App Router UI (React 19, Tailwind v4, shadcn-style primitives)   │
│ Client components: forms, scanner (camera), charts (Recharts), chat UI   │
│ Service worker: cached app shell + IndexedDB outbox for unsynced writes  │
└───────────────▲───────────────────────────────────────▲──────────────────┘
                │ Server Actions / Route Handlers        │ supabase-js (anon key, RLS)
┌───────────────┴───────────── Next.js server (Node) ────┴──────────────────┐
│ src/proxy.ts            – refreshes Supabase session cookie, redirects   │
│ src/server/dal/*        – Data Access Layer: every DB read/write, Zod-   │
│                           validated, always scoped to auth.uid()          │
│ src/server/ai/*         – provider-independent AI layer (AiProvider)     │
│ src/server/food/*       – Open Food Facts v3 client + normalisation      │
│ src/lib/calc/*          – pure, unit-tested domain math (nutrition,       │
│                           recipes, energy, activity overlap, progression) │
└───────────────▲──────────────────────────────▲───────────────────────────┘
                │                              │ HTTPS, server-side key only
┌───────────────┴─────────── Supabase ─┐  ┌────┴───────────────────────────┐
│ Postgres (RLS on every table)        │  │ AI provider (Anthropic default; │
│ Auth (email + password, reset)       │  │ swappable via AiProvider)       │
│ Storage (progress-photos, meal-      │  │ Open Food Facts API v3          │
│ photos: private, per-user folders)   │  └─────────────────────────────────┘
└──────────────────────────────────────┘
```

Key decisions

| Decision | Why |
|---|---|
| Next.js 16 App Router, **`cacheComponents` off** | Almost every screen is per-user and session-dependent. Request-time rendering with RLS is simpler and safer than layering `use cache: private` over Supabase cookies. Can be revisited for public pages. |
| Supabase RLS is the security boundary | The UI hides things; the database enforces them. Each user-owned table has `user_id = auth.uid()` policies. The service-role key is never used in request paths. |
| Data Access Layer (`src/server/dal`) | One place that validates input (Zod), checks the session and talks to Supabase. Components never build queries. |
| Pure calculation modules | Food/recipe totals, energy estimates, activity-overlap rules and progression are plain functions with unit tests, used both by UI and by the AI context builder. |
| Provider-independent AI | `AiProvider` interface (`chat`, `analyzeImage`, `structured`). Default adapter: Anthropic Messages API. AI only receives a **context pack** built from real DB rows, every item labelled `confirmed` or `estimate`. |
| Age-aware safety layer | `src/lib/safety` derives `isMinor` from date of birth (Europe/Vilnius). Under 18: no deficit targets, no calorie limits, no "earn food with exercise" maths; AI system prompt gets matching rules. |
| i18n-ready | All UI strings in `src/i18n/lt.ts` behind a `t()` helper; `en.ts` can be added later. |
| PWA | `app/manifest.ts`, icons, a small hand-written service worker (app-shell cache, network-first for data), IndexedDB outbox for writes made offline, flagged "nesinchronizuota" until confirmed. |

## 2. Folder structure

```
nutrix/
├─ docs/ARCHITECTURE.md
├─ supabase/
│  ├─ config.toml               (via `supabase init`)
│  ├─ migrations/0001_init.sql  schema + RLS + indexes + storage buckets
│  └─ seed.sql                  exercise library + generic foods
├─ public/                      icons, sw.js
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login, register, reset-password, update-password
│  │  ├─ (app)/                 protected shell (sidebar / bottom nav)
│  │  │  ├─ dashboard/  nutrition/  activity/  scanner/  workouts/
│  │  │  ├─ progress/   coach/      analytics/ settings/  checkin/
│  │  │  └─ onboarding/
│  │  ├─ api/                   route handlers (AI streaming, OFF proxy)
│  │  ├─ auth/callback/route.ts Supabase PKCE / reset callback
│  │  ├─ manifest.ts  layout.tsx  globals.css
│  ├─ components/
│  │  ├─ ui/                    button, card, input, dialog… (shadcn style)
│  │  ├─ layout/                app shell, sidebar, bottom nav
│  │  └─ <feature>/             feature components
│  ├─ lib/
│  │  ├─ calc/                  nutrition, recipe, energy, activity, workout
│  │  ├─ safety/                age rules
│  │  ├─ validation/            Zod schemas (shared client/server)
│  │  ├─ date.ts                Europe/Vilnius helpers
│  │  └─ utils.ts
│  ├─ server/
│  │  ├─ supabase/              server client, admin client (scripts only)
│  │  ├─ dal/                   per-domain data access
│  │  ├─ ai/                    provider interface, adapters, prompts, context
│  │  └─ food/                  Open Food Facts client
│  ├─ i18n/
│  ├─ types/database.ts         generated by `supabase gen types`
│  └─ proxy.ts
└─ tests/                       vitest unit + integration (RLS against local Supabase)
```

## 3. Database schema (summary)

Full SQL: `supabase/migrations/0001_init.sql`. All PKs are `uuid default gen_random_uuid()`, all tables have `created_at`/`updated_at`, all user tables have `user_id → auth.users on delete cascade` and RLS.

| Table | Purpose / notable columns |
|---|---|
| profiles | 1:1 with auth user. display_name, date_of_birth, sex (for BMR, optional), height_cm, activity_level, avg_daily_steps, workout_freq, goals[], dietary_prefs[], allergies[], onboarding_completed_at |
| user_preferences | locale, units, ai_memory (long-term preferences the coach may remember, user-editable), notifications |
| body_metrics | measured_on, weight_kg, body_fat_pct, waist/chest/arm/thigh_cm, custom jsonb, photo_path |
| foods | user_id **nullable** (null = shared catalogue, read-only to users), name, brand, barcode, preparation (`raw`/`cooked`/`na`), kcal/protein/carb/fat/fiber per 100 g, source (`off`/`manual`/`ai`/`seed`), source_ref, off_last_fetched |
| favorite_foods | user_id, food_id (unique pair) |
| meals | user_id, eaten_on (date, Vilnius), meal_type (breakfast/lunch/dinner/snack), name, is_template (saved meal) |
| meal_items | meal_id, food_id, grams, **snapshot** of per-100 g values (diary stays correct if food is edited), is_estimate, ai_confidence |
| recipes / recipe_items | servings, total_cooked_weight_g (optional), items with grams + food_id |
| daily_goals | effective_from, kcal/protein/fiber/water/steps, source (`user`/`professional`/`estimate`), is_hard_limit always false for minors |
| water_logs | logged_at, ml |
| step_logs | day (unique per user), steps, source (`manual`/`healthkit` future) |
| activity_logs | day, activity_type, duration_min, intensity, is_pe_class, includes_steps (overlap flag), workout_id (link to avoid double count), notes |
| morning_checkins | day (unique per user), sleep_hours, sleep_quality, energy, mood, soreness, pain_notes, planned_workout, weight_kg, notes, ai_analysis |
| evening_checkins | day (unique per user), workout_done, energy, nutrition_rating, meal_satisfaction, mood, pain_notes, went_well, improve_tomorrow, ai_reflection |
| exercise_library | user_id nullable (null = built-in), name, muscle_group, equipment |
| workouts | started_at, finished_at, template_id (self ref), is_template, name, notes |
| workout_exercises | workout_id, exercise_id, position, notes, rest_seconds |
| workout_sets | workout_exercise_id, set_number, weight_kg, reps, rir, rpe, completed |
| ai_conversations / ai_messages | title; role, content, context_snapshot jsonb (what data the reply was based on) |
| weekly_reports | week_start (unique per user), metrics jsonb, report_md |

Storage buckets `progress-photos` and `meal-photos` are private; policies only allow paths that start with `<auth.uid()>/`.

## 4. External services

| Service | Needed for | Config |
|---|---|---|
| Supabase project (or local `supabase start`) | DB, Auth, Storage | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key), `SUPABASE_SERVICE_ROLE_KEY` (seeding/scripts only) |
| AI provider | Coach, text/photo food estimates, check-in analysis, weekly report | `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`, `AI_MODEL` |
| Open Food Facts API v3 | Barcode lookup / product search | No key. Requires a descriptive `User-Agent` (`OFF_USER_AGENT`). Data is ODbL: show attribution, keep share-alike for derived DB. |
| Barcode decoding | Camera scanning | Client library (`@zxing/browser`), native `BarcodeDetector` when available |

## 5. Milestones

| # | Milestone | Deliverable |
|---|---|---|
| 1 | Foundations | Project, structure, schema + RLS migration, Supabase clients, proxy, calc libs + tests, docs |
| 2 | Design system + shell | Tokens, UI primitives, sidebar/bottom nav, i18n |
| 3 | Auth | Register, login, logout, reset, protected routes |
| 4 | Onboarding + profile | Multi-step form, age logic, editable settings |
| 5 | Dashboard | Real aggregates, quick actions |
| 6 | Nutrition | Diary, search, manual foods, favourites, saved meals, recipes |
| 7 | Scanner | Camera + OFF v3 + fallbacks |
| 8 | Activity | Steps, activities, PE quick-entry, overlap rules, energy context |
| 9 | Workouts | Library, templates, live session, rest timer, PRs, progression |
| 10 | Body progress | Metrics, charts 7/30/90/all, photos |
| 11 | Check-ins | Morning/evening forms + AI analysis |
| 12 | AI Coach | Persistent chat, context builder, quick actions, memory |
| 13 | Analytics + weekly report | Charts, scheduled/On-demand weekly report |
| 14 | PWA | Manifest, SW, offline outbox, iOS install guidance |

Each milestone ends with `npm run typecheck && npm run lint && npm test`.

## 6. Security considerations

- RLS on every table; policies use `(select auth.uid())` for performance. Shared catalogue rows (`user_id is null`) are read-only.
- Server validates every mutation with Zod; user_id is **never** taken from the client — it comes from `auth.getUser()` on the server.
- Use `supabase.auth.getUser()` (verifies with Auth server) for authorization decisions, not just the cookie session.
- Service-role key only in scripts / seed, never imported by app code (`server-only` guard + lint rule).
- AI keys only on the server; AI routes require a session and are rate-limited per user.
- Private storage buckets; signed URLs with short expiry for photos.
- Health-adjacent data: no third-party analytics, account deletion cascades all rows and storage objects.
- AI prompt-injection: food names / notes from OFF or users are passed as data, never as instructions.

## 7. Technical limitations

- **Apple Health / HealthKit is not reachable from a PWA.** Steps are entered manually. Prepared for a native iOS companion: `step_logs.source` / `activity_logs.source` already accept `'healthkit'`, step logs are one row per (user, day) so a sync can upsert, and all activity math (`summarizeActivity`) works on day totals regardless of source. A companion would authenticate with Supabase Auth and write through RLS; manual entries should win over synced ones for the same day (to be decided when built).
- iOS PWA camera: works over HTTPS in Safari/standalone mode; `BarcodeDetector` is not on iOS, so ZXing (JS) decodes frames — slower in low light.
- iOS PWAs have no reliable background sync; the offline outbox flushes when the app is reopened.
- Energy expenditure (BMR/TDEE, activity kcal) is an estimate with typical ±10–20 % error; it is always shown as a range and never as a food allowance.
- AI photo portion estimates can be far off (hidden oil, sauces); entries always need user confirmation.
- Open Food Facts data is crowd-sourced and may be incomplete or wrong; the UI lets users correct a product into a personal copy.
- Weekly reports need a scheduler (Supabase cron / Vercel cron); until configured, they can be generated on demand.
