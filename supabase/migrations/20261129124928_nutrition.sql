-- Stage 6: food search + one diary meal per type per day.

-- Accent-insensitive search text: "vistiena" finds "Vištiena".
-- translate() is immutable, so this can be a stored generated column
-- (no unaccent/pg_trgm extension needed). The app normalises queries the
-- same way (src/lib/food-search.ts).
alter table public.foods
  add column search_text text generated always as (
    lower(translate(
      name || ' ' || coalesce(brand, ''),
      'ĄČĘĖĮŠŲŪŽąčęėįšųūž',
      'ACEEISUUZaceeisuuz'
    ))
  ) stored;

-- Replaces the unused full-text index from the init migration.
drop index if exists public.foods_name_search;

-- At most one diary meal per user, day and meal type (templates excluded).
create unique index meals_one_per_type_per_day
  on public.meals (user_id, eaten_on, meal_type)
  where not is_template;

-- Recent-foods lookup.
create index meal_items_user_created on public.meal_items (user_id, created_at desc);
