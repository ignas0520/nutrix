-- Hardening from Supabase security advisor.
-- 1. Pin search_path on the updated_at trigger function.
alter function public.set_updated_at() set search_path = '';

-- 2. Trigger-only functions must not be callable via /rest/v1/rpc.
--    (Triggers still fire: EXECUTE is checked when the trigger is created, not when it runs.)
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.assert_same_owner() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
