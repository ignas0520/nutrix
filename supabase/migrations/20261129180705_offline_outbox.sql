-- Offline outbox (PWA): water entries made offline carry the client-generated
-- id so a retried sync never inserts the same glass twice.
-- Steps (one row per day) and weigh-ins (updated per day) are idempotent already.
alter table public.water_logs add column client_id uuid;

-- Plain (non-partial) unique index so `on conflict (user_id, client_id)` works;
-- NULLs stay distinct, so online entries without a client_id are unaffected.
create unique index water_logs_user_client on public.water_logs (user_id, client_id);
