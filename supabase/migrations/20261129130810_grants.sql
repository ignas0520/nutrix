-- Explicit table privileges for the Data API roles.
-- Newer Supabase projects no longer grant these automatically, so without
-- this every query fails with "permission denied for table …".
--
-- `authenticated`: signed-in users. Row Level Security still limits them to
--   their own rows (and read-only shared catalogue rows).
-- `service_role`: trusted server jobs (bypasses RLS).
-- `anon`: deliberately NO access — every NUTRIX feature requires sign-in.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- profiles rows are created by the signup trigger and removed with the auth
-- user; users may only read and update their own.
revoke insert, delete on public.profiles from authenticated;
-- user_preferences: same lifecycle.
revoke insert, delete on public.user_preferences from authenticated;

-- Tables added by future migrations (run as the same owner) get the same grants.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
