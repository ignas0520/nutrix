-- AI usage events for per-user rate limits on AI features that store no
-- other row per request (food photo recognition). No content is stored,
-- only what kind of request it was and when.
create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('food_photo')),
  created_at timestamptz not null default now()
);
create index ai_usage_events_user_kind on public.ai_usage_events (user_id, kind, created_at desc);

alter table public.ai_usage_events enable row level security;

create policy ai_usage_owner_select on public.ai_usage_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy ai_usage_owner_insert on public.ai_usage_events
  for insert to authenticated with check (user_id = (select auth.uid()));
-- No update/delete policies: users cannot rewrite their usage history.

grant select, insert on public.ai_usage_events to authenticated;
grant all on public.ai_usage_events to service_role;
