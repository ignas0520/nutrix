/**
 * In-process Postgres (PGlite) with a minimal stub of the Supabase pieces the
 * migration depends on: `auth.users`, `auth.uid()`, the `authenticated` role,
 * and `storage.buckets/objects/foldername`. This lets us run the real
 * migration and verify Row Level Security without Docker.
 *
 * It is NOT a full Supabase emulation — run the same suite against
 * `supabase start` before releases (see README).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;

create schema storage;
create table storage.buckets (
  id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id), name text
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant usage on schema storage to authenticated;
grant all on storage.objects to authenticated;
grant execute on function storage.foldername(text) to authenticated;
`;

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = join(process.cwd(), "supabase", "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  // No extra grants here on purpose: table privileges must come from the
  // migrations, exactly as on a real Supabase project.
  await db.exec(readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8"));
  return db;
}

/** Simulate Supabase Auth sign-up (fires the on_auth_user_created trigger). */
export async function createUser(db: PGlite, id: string): Promise<void> {
  await db.query("reset role");
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.local`]);
}

/** Run a callback as an authenticated user, like a request carrying their JWT. */
export async function asUser<T>(db: PGlite, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.query("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}
