-- Optional weekly goals and reminder settings, stored on the user's own
-- preferences row (RLS + grants on user_preferences already apply).
-- Idempotent: safe to run more than once.
alter table public.user_preferences
  add column if not exists weekly_goals jsonb not null default '{}'::jsonb,
  add column if not exists reminders jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_preferences_weekly_goals_object') then
    alter table public.user_preferences
      add constraint user_preferences_weekly_goals_object check (jsonb_typeof(weekly_goals) = 'object' and pg_column_size(weekly_goals) < 4096);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'user_preferences_reminders_object') then
    alter table public.user_preferences
      add constraint user_preferences_reminders_object check (jsonb_typeof(reminders) = 'object' and pg_column_size(reminders) < 4096);
  end if;
end $$;
