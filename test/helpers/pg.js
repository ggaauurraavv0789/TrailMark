// An in-memory Postgres with the small part of Supabase the migration needs, then the real migration.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// Every migration, in name (date) order, as `supabase db push` runs them.
const DIR = new URL('../../supabase/migrations/', import.meta.url);
export const MIGRATIONS = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort().map((f) => fs.readFileSync(new URL(f, DIR), 'utf8'));
// The small part of Supabase the migration relies on: roles, auth.uid(), storage tables and default grants.
export const SUPABASE_STUB = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
  create schema storage; create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage, public to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated, service_role; grant execute on function storage.foldername(text) to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export const U = { maker: '00000000-0000-4000-8000-000000000001', rider2: '00000000-0000-4000-8000-000000000002', rider3: '00000000-0000-4000-8000-000000000003' };
export const line = JSON.stringify([{ lat: 23.03, lng: 72.52 }, { lat: 23.031, lng: 72.52 }]);

export async function startDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const m of MIGRATIONS) await db.exec(m);
  for (const id of Object.values(U)) await db.query('insert into auth.users (id) values ($1)', [id]);
  /** Runs SQL as a signed-in rider (row rules on) or as the server (service_role). */
  const as = async (who, sql, params = []) => {
    await db.exec('begin');
    try {
      if (who === 'server') await db.exec('set local role service_role');
      else if (who === 'anon') await db.exec('set local role anon');
      else { await db.exec('set local role authenticated'); await db.query("select set_config('request.jwt.claim.sub', $1, true)", [U[who]]); }
      const r = await db.query(sql, params);
      await db.exec('commit'); return r.rows;
    } catch (e) { await db.exec('rollback'); throw e; }
  };
  for (const [k, id] of Object.entries(U)) await as(k, 'insert into profiles (id, can_check, home_place) values ($1, true, $2)', [id, k === 'rider3' ? 'Elsewhere' : 'Green Park']);
  return { db, as };
}
