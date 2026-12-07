-- In-app feedback ("Kažkas neveikia?"). Users write and read only their own
-- rows; the owner reads all of them in the Supabase dashboard (service role).
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'other' check (kind in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 3 and 2000),
  page text check (char_length(page) <= 200),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists feedback_user_created on public.feedback (user_id, created_at desc);

alter table public.feedback enable row level security;

drop policy if exists "feedback: owner inserts" on public.feedback;
create policy "feedback: owner inserts" on public.feedback
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "feedback: owner reads" on public.feedback;
create policy "feedback: owner reads" on public.feedback
  for select to authenticated using (user_id = (select auth.uid()));

grant select, insert on public.feedback to authenticated;
grant all on public.feedback to service_role;
