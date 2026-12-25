-- Papeis que o Supabase cria
do $$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','supabase_admin','authenticator',
      'supabase_auth_admin','supabase_storage_admin','dashboard_user','pgbouncer','supabase_read_only_user',
      'supabase_realtime_admin','supabase_functions_admin','pgsodium_keyholder','pgsodium_keyiduser',
      'pgsodium_keymaker','pgtle_admin','readonly'] loop
    begin execute format('create role %I nologin', r);
    exception when duplicate_object then null; end;
  end loop;
end $$;
alter role authenticator login; alter role supabase_admin superuser login;
grant anon, authenticated, service_role to authenticator;

create schema if not exists auth;      create schema if not exists storage;
create schema if not exists extensions; create schema if not exists graphql;
create schema if not exists graphql_public; create schema if not exists realtime;
create schema if not exists vault;     create schema if not exists pgbouncer;
create schema if not exists supabase_functions; create schema if not exists cron;
create schema if not exists net;       create schema if not exists pgsodium;
create schema if not exists supabase_migrations;
create schema if not exists analytics; create schema if not exists internal;

create extension if not exists "uuid-ossp" schema extensions;
create extension if not exists pgcrypto schema extensions;
create extension if not exists pg_trgm  schema extensions;
create extension if not exists btree_gist schema extensions;
create extension if not exists citext   schema extensions;
create extension if not exists unaccent schema extensions;
create extension if not exists hstore   schema extensions;
create extension if not exists tablefunc schema extensions;

-- auth.users minimo (muitas migrations tem FK para ele)
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text, encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb,
  raw_app_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now(),
  updated_at timestamptz default now(), last_sign_in_at timestamptz,
  email_confirmed_at timestamptz, phone text, deleted_at timestamptz,
  banned_until timestamptz, is_sso_user boolean default false, aud text, role text);
create table if not exists auth.identities (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  provider text, identity_data jsonb default '{}'::jsonb, created_at timestamptz default now());
create table if not exists auth.sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz default now(), not_after timestamptz, aal text);
create table if not exists auth.mfa_factors (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  status text, factor_type text, created_at timestamptz default now());
create table if not exists auth.refresh_tokens (
  id bigserial primary key, user_id uuid, token text, revoked boolean default false,
  created_at timestamptz default now());

create or replace function auth.uid() returns uuid language sql stable as
  $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
create or replace function auth.role() returns text language sql stable as
  $f$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $f$;
create or replace function auth.email() returns text language sql stable as
  $f$ select nullif(current_setting('request.jwt.claim.email', true), '') $f$;
create or replace function auth.jwt() returns jsonb language sql stable as
  $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $f$;

-- storage minimo
create table if not exists storage.buckets (
  id text primary key, name text, owner uuid, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now());
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, metadata jsonb, path_tokens text[], created_at timestamptz default now(),
  updated_at timestamptz default now(), last_accessed_at timestamptz, version text);
create or replace function storage.foldername(name text) returns text[] language sql immutable as
  $f$ select string_to_array(name, '/') $f$;
create or replace function storage.filename(name text) returns text language sql immutable as
  $f$ select (string_to_array(name, '/'))[array_length(string_to_array(name,'/'),1)] $f$;
create or replace function storage.extension(name text) returns text language sql immutable as
  $f$ select split_part(name, '.', -1) $f$;

-- stubs das extensoes que nao existem no PG stock
create table if not exists cron.job (
  jobid bigserial primary key, schedule text, command text, nodename text default 'localhost',
  nodeport int default 5432, database text default current_database(), username text default current_user,
  active boolean default true, jobname text unique);
create table if not exists cron.job_run_details (
  jobid bigint, runid bigserial primary key, status text, return_message text,
  start_time timestamptz, end_time timestamptz);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
  language plpgsql as $f$ declare id bigint; begin
    insert into cron.job(schedule, command, jobname) values (schedule, command, job_name)
      on conflict (jobname) do update set schedule=excluded.schedule, command=excluded.command
      returning jobid into id; return id; end $f$;
create or replace function cron.schedule(schedule text, command text) returns bigint
  language plpgsql as $f$ declare id bigint; begin
    insert into cron.job(schedule, command) values (schedule, command) returning jobid into id; return id; end $f$;
create or replace function cron.unschedule(job_name text) returns boolean
  language plpgsql as $f$ begin delete from cron.job where jobname = job_name; return true; end $f$;
create or replace function cron.unschedule(job_id bigint) returns boolean
  language plpgsql as $f$ begin delete from cron.job where jobid = job_id; return true; end $f$;
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000) returns bigint
  language sql as $f$ select 1::bigint $f$;
create or replace function net.http_get(url text, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000) returns bigint
  language sql as $f$ select 1::bigint $f$;
create table if not exists vault.secrets (
  id uuid primary key default gen_random_uuid(), name text unique, secret text,
  description text, created_at timestamptz default now());
create or replace view vault.decrypted_secrets as
  select id, name, secret as decrypted_secret, description, created_at from vault.secrets;

create table if not exists supabase_migrations.schema_migrations (
  version text primary key, statements text[], name text);
