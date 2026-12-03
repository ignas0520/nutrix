-- NUTRIX initial schema
-- Every user-owned table: uuid PK, user_id -> auth.users (cascade), timestamps, RLS.
-- Policies use (select auth.uid()) so Postgres evaluates it once per statement.

-- gen_random_uuid() is built into Postgres 13+; no extension required.

-- ───────────────────────── enums ─────────────────────────
create type public.meal_type as enum ('breakfast', 'lunch', 'dinner', 'snack');
create type public.food_source as enum ('off', 'manual', 'ai', 'seed', 'recipe');
create type public.food_preparation as enum ('raw', 'cooked', 'na');
create type public.intensity as enum ('light', 'moderate', 'vigorous');
create type public.activity_level as enum ('sedentary', 'light', 'moderate', 'active', 'very_active');
create type public.sex as enum ('female', 'male', 'unspecified');
create type public.goal_source as enum ('user', 'professional', 'estimate');
create type public.data_source as enum ('manual', 'healthkit', 'import');
create type public.ai_role as enum ('user', 'assistant', 'system');

-- ─────────────────────── helpers ─────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ─────────────────────── profiles ────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  date_of_birth date check (date_of_birth > '1900-01-01'),
  sex public.sex not null default 'unspecified',
  height_cm numeric(5,1) check (height_cm between 50 and 260),
  body_fat_pct numeric(4,1) check (body_fat_pct between 2 and 70),
  activity_level public.activity_level,
  avg_daily_steps integer check (avg_daily_steps between 0 and 100000),
  workouts_per_week smallint check (workouts_per_week between 0 and 14),
  goals text[] not null default '{}',
  dietary_preferences text[] not null default '{}',
  allergies text[] not null default '{}',
  timezone text not null default 'Europe/Vilnius',
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  locale text not null default 'lt' check (locale in ('lt', 'en')),
  water_goal_ml integer check (water_goal_ml between 0 and 10000),
  -- Long-term facts the AI coach may remember; user can view and edit.
  ai_memory jsonb not null default '[]'::jsonb,
  ai_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create profile + preferences rows when a user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────── body ────────────────────────────
create table public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  measured_on date not null,
  weight_kg numeric(5,2) check (weight_kg between 20 and 400),
  body_fat_pct numeric(4,1) check (body_fat_pct between 2 and 70),
  waist_cm numeric(5,1), chest_cm numeric(5,1), arm_cm numeric(5,1), thigh_cm numeric(5,1),
  custom jsonb not null default '{}'::jsonb,   -- {"neck_cm": 38, ...}
  photo_path text,                             -- storage: progress-photos/<uid>/...
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index body_metrics_user_day on public.body_metrics (user_id, measured_on desc);

-- ─────────────────────── foods ───────────────────────────
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null = shared catalogue
  name text not null check (char_length(name) between 1 and 200),
  brand text check (char_length(brand) <= 120),
  barcode text check (barcode ~ '^[0-9]{6,14}$'),
  preparation public.food_preparation not null default 'na',
  kcal_100g numeric(6,1) not null check (kcal_100g between 0 and 950),
  protein_100g numeric(5,2) not null check (protein_100g between 0 and 100),
  carbs_100g numeric(5,2) not null check (carbs_100g between 0 and 100),
  fat_100g numeric(5,2) not null check (fat_100g between 0 and 100),
  fiber_100g numeric(5,2) check (fiber_100g between 0 and 100),
  sugar_100g numeric(5,2) check (sugar_100g between 0 and 100),
  salt_100g numeric(5,2) check (salt_100g between 0 and 100),
  source public.food_source not null,
  source_ref text,                -- e.g. OFF product code / url
  is_estimate boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (protein_100g + carbs_100g + fat_100g <= 100.5)
);
create index foods_user on public.foods (user_id);
create index foods_barcode on public.foods (barcode) where barcode is not null;
create unique index foods_user_barcode_prep on public.foods (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), barcode, preparation) where barcode is not null;
create index foods_name_search on public.foods using gin (to_tsvector('simple', name || ' ' || coalesce(brand, '')));

create table public.favorite_foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  food_id uuid not null references public.foods (id) on delete cascade,
  default_grams numeric(7,1) check (default_grams > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, food_id)
);

-- ─────────────────────── meals ───────────────────────────
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  eaten_on date,                  -- null when is_template
  meal_type public.meal_type not null,
  name text check (char_length(name) <= 120),
  is_template boolean not null default false,   -- "saved meal"
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_template or eaten_on is not null)
);
create index meals_user_day on public.meals (user_id, eaten_on desc) where not is_template;
create index meals_user_templates on public.meals (user_id) where is_template;

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  meal_id uuid not null references public.meals (id) on delete cascade,
  food_id uuid references public.foods (id) on delete set null,
  recipe_id uuid,                 -- fk added after recipes
  grams numeric(7,1) not null check (grams > 0 and grams <= 5000),
  -- Snapshot of per-100 g values at logging time, so history never shifts.
  food_name text not null,
  kcal_100g numeric(6,1) not null,
  protein_100g numeric(5,2) not null,
  carbs_100g numeric(5,2) not null,
  fat_100g numeric(5,2) not null,
  fiber_100g numeric(5,2),
  is_estimate boolean not null default false,
  ai_confidence numeric(3,2) check (ai_confidence between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meal_items_meal on public.meal_items (meal_id);
create index meal_items_user on public.meal_items (user_id);

-- ─────────────────────── recipes ─────────────────────────
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  servings numeric(5,2) not null default 1 check (servings > 0),
  cooked_weight_g numeric(7,1) check (cooked_weight_g > 0),  -- optional, for per-gram logging
  instructions text check (char_length(instructions) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_user on public.recipes (user_id);

create table public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  food_id uuid not null references public.foods (id) on delete restrict,
  grams numeric(7,1) not null check (grams > 0 and grams <= 20000),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipe_items_recipe on public.recipe_items (recipe_id);

alter table public.meal_items
  add constraint meal_items_recipe_fk foreign key (recipe_id) references public.recipes (id) on delete set null;

-- ─────────────────────── goals & logs ────────────────────
create table public.daily_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  effective_from date not null,
  kcal integer check (kcal between 800 and 6000),
  protein_g integer check (protein_g between 0 and 400),
  fiber_g integer check (fiber_g between 0 and 100),
  water_ml integer check (water_ml between 0 and 10000),
  steps integer check (steps between 0 and 100000),
  source public.goal_source not null default 'user',
  -- Targets are guidance, never treated as hard daily limits in the UI.
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, effective_from)
);

create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  logged_at timestamptz not null default now(),
  ml integer not null check (ml between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index water_logs_user_day on public.water_logs (user_id, day desc);

create table public.step_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  steps integer not null check (steps between 0 and 150000),
  source public.data_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  is_template boolean not null default false,
  template_id uuid references public.workouts (id) on delete set null,
  day date,
  started_at timestamptz,
  finished_at timestamptz,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finished_at is null or started_at is null or finished_at >= started_at)
);
create index workouts_user_day on public.workouts (user_id, day desc) where not is_template;

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  activity_type text not null check (activity_type ~ '^[a-z_]{2,40}$'),
  custom_name text check (char_length(custom_name) <= 80),
  duration_min smallint not null check (duration_min between 1 and 1440),
  intensity public.intensity not null,
  is_pe_class boolean not null default false,
  -- true when the user says this activity's steps are already in the step count
  steps_included boolean,
  workout_id uuid references public.workouts (id) on delete set null,
  distance_km numeric(6,2) check (distance_km >= 0),
  notes text check (char_length(notes) <= 1000),
  source public.data_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activity_logs_user_day on public.activity_logs (user_id, day desc);

-- ─────────────────────── check-ins ───────────────────────
create table public.morning_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  sleep_hours numeric(3,1) check (sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  energy smallint check (energy between 1 and 5),
  mood text check (char_length(mood) <= 300),
  soreness smallint check (soreness between 1 and 5),
  pain_notes text check (char_length(pain_notes) <= 1000),
  planned_workout text check (char_length(planned_workout) <= 300),
  weight_kg numeric(5,2) check (weight_kg between 20 and 400),
  notes text check (char_length(notes) <= 2000),
  ai_analysis text,
  ai_generated_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);

create table public.evening_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  workout_done boolean,
  energy smallint check (energy between 1 and 5),
  nutrition_rating smallint check (nutrition_rating between 1 and 5),
  meal_satisfaction smallint check (meal_satisfaction between 1 and 5),
  mood text check (char_length(mood) <= 300),
  pain_notes text check (char_length(pain_notes) <= 1000),
  went_well text check (char_length(went_well) <= 1000),
  improve_tomorrow text check (char_length(improve_tomorrow) <= 1000),
  ai_reflection text,
  ai_generated_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);

-- ─────────────────────── workouts ────────────────────────
create table public.exercise_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null = built-in
  name text not null check (char_length(name) between 1 and 120),
  name_en text,
  muscle_group text not null,
  equipment text,
  is_bodyweight boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exercise_library_user on public.exercise_library (user_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid not null references public.exercise_library (id) on delete restrict,
  position smallint not null default 0,
  rest_seconds smallint check (rest_seconds between 0 and 1800),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_exercises_workout on public.workout_exercises (workout_id);
create index workout_exercises_exercise on public.workout_exercises (user_id, exercise_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  set_number smallint not null check (set_number between 1 and 50),
  weight_kg numeric(6,2) check (weight_kg between 0 and 1000),
  reps smallint check (reps between 0 and 500),
  target_reps smallint check (target_reps between 0 and 500),
  rir smallint check (rir between 0 and 10),
  rpe numeric(3,1) check (rpe between 1 and 10),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workout_exercise_id, set_number)
);
create index workout_sets_we on public.workout_sets (workout_exercise_id);

-- ─────────────────────── AI ──────────────────────────────
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user on public.ai_conversations (user_id, updated_at desc);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role public.ai_role not null,
  content text not null check (char_length(content) <= 40000),
  -- Which records the answer was grounded on (ids + date ranges), for transparency.
  context_snapshot jsonb,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_messages_conv on public.ai_messages (conversation_id, created_at);

create table public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,           -- Monday, Europe/Vilnius
  metrics jsonb not null,             -- computed aggregates the report is based on
  report_md text not null,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

-- ─────────────── updated_at triggers + RLS ───────────────
do $$
declare
  t text;
  owner_col text;
begin
  foreach t in array array[
    'profiles','user_preferences','body_metrics','foods','favorite_foods','meals','meal_items',
    'recipes','recipe_items','daily_goals','water_logs','step_logs','workouts','activity_logs',
    'morning_checkins','evening_checkins','exercise_library','workout_exercises','workout_sets',
    'ai_conversations','ai_messages','weekly_reports'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Strictly private tables: owner can do everything, nobody else anything.
  foreach t in array array[
    'body_metrics','favorite_foods','meals','meal_items','recipes','recipe_items','daily_goals',
    'water_logs','step_logs','workouts','activity_logs','morning_checkins','evening_checkins',
    'workout_exercises','workout_sets','ai_conversations','ai_messages','weekly_reports','user_preferences'
  ] loop
    execute format($p$
      create policy %I on public.%I for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()))
    $p$, t || '_owner_all', t);
  end loop;
end $$;

-- profiles: keyed by id
create policy profiles_owner_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_owner_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Shared catalogues: everyone signed in can read shared rows (user_id null) + own rows;
-- users may only write their own rows.
create policy foods_read on public.foods for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy foods_insert on public.foods for insert to authenticated with check (user_id = (select auth.uid()));
create policy foods_update on public.foods for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy foods_delete on public.foods for delete to authenticated using (user_id = (select auth.uid()));

create policy exercise_read on public.exercise_library for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy exercise_insert on public.exercise_library for insert to authenticated with check (user_id = (select auth.uid()));
create policy exercise_update on public.exercise_library for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy exercise_delete on public.exercise_library for delete to authenticated using (user_id = (select auth.uid()));

-- Child rows must point at parents the same user owns (prevents attaching
-- your rows to someone else's meal/workout by guessing a uuid).
create or replace function public.assert_same_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  parent_owner uuid;
begin
  if tg_table_name = 'meal_items' then
    select user_id into parent_owner from public.meals where id = new.meal_id;
  elsif tg_table_name = 'recipe_items' then
    select user_id into parent_owner from public.recipes where id = new.recipe_id;
  elsif tg_table_name = 'workout_exercises' then
    select user_id into parent_owner from public.workouts where id = new.workout_id;
  elsif tg_table_name = 'workout_sets' then
    select user_id into parent_owner from public.workout_exercises where id = new.workout_exercise_id;
  elsif tg_table_name = 'ai_messages' then
    select user_id into parent_owner from public.ai_conversations where id = new.conversation_id;
  elsif tg_table_name = 'favorite_foods' then
    select coalesce(user_id, new.user_id) into parent_owner from public.foods where id = new.food_id;
  end if;
  if parent_owner is null or parent_owner <> new.user_id then
    raise exception 'parent row not owned by user' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger meal_items_owner before insert or update on public.meal_items for each row execute function public.assert_same_owner();
create trigger recipe_items_owner before insert or update on public.recipe_items for each row execute function public.assert_same_owner();
create trigger workout_exercises_owner before insert or update on public.workout_exercises for each row execute function public.assert_same_owner();
create trigger workout_sets_owner before insert or update on public.workout_sets for each row execute function public.assert_same_owner();
create trigger ai_messages_owner before insert or update on public.ai_messages for each row execute function public.assert_same_owner();
create trigger favorite_foods_owner before insert or update on public.favorite_foods for each row execute function public.assert_same_owner();

-- ─────────────────────── storage ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('progress-photos', 'progress-photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic']),
  ('meal-photos', 'meal-photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;

create policy "own photos read" on storage.objects for select to authenticated
  using (bucket_id in ('progress-photos','meal-photos') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photos insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('progress-photos','meal-photos') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photos update" on storage.objects for update to authenticated
  using (bucket_id in ('progress-photos','meal-photos') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id in ('progress-photos','meal-photos') and (storage.foldername(name))[1] = (select auth.uid())::text);
