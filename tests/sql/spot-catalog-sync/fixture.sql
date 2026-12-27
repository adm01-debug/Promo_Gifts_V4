-- Fixture do harness tests/sql/spot-catalog-sync (PostgreSQL descartavel).
-- Nada aqui fala com Supabase: stubs no lugar de pg_net, cron, vault e das funcoes
-- de producao que a migration chama. O alvo dos testes sao as funcoes NOVAS de
-- 20261213150000_spot_catalog_daily_sync.

CREATE SCHEMA IF NOT EXISTS net;
CREATE SCHEMA IF NOT EXISTS cron;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE SCHEMA IF NOT EXISTS harness;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
    CREATE ROLE authenticator NOLOGIN;
  END IF;
END $roles$;

-- ---------- stubs de plataforma ----------
CREATE TABLE IF NOT EXISTS harness.http_script (
  seq     int PRIMARY KEY,
  status  int NOT NULL,
  content text
);

CREATE TABLE IF NOT EXISTS harness.http_calls (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  seq        int,
  url        text,
  timeout_ms int
);

CREATE SEQUENCE IF NOT EXISTS harness.http_req_seq START 1000;

CREATE TABLE IF NOT EXISTS net._http_response (
  id          bigint PRIMARY KEY,
  status_code int,
  content     text
);

-- Roteiro de respostas: cada chamada consome a menor seq disponivel.
CREATE OR REPLACE FUNCTION net.http_get(
  url text DEFAULT NULL,
  timeout_milliseconds int DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql
AS $stub$
DECLARE
  v_seq int;
  v_row harness.http_script;
  v_id  bigint;
BEGIN
  SELECT min(s.seq) INTO v_seq FROM harness.http_script s;
  IF v_seq IS NULL THEN
    RAISE EXCEPTION 'harness: nenhuma resposta roteirizada em harness.http_script';
  END IF;

  SELECT s.seq, s.status, s.content INTO v_row FROM harness.http_script s WHERE s.seq = v_seq;
  DELETE FROM harness.http_script s WHERE s.seq = v_seq;

  v_id := nextval('harness.http_req_seq');
  INSERT INTO net._http_response (id, status_code, content)
  VALUES (v_id, v_row.status, v_row.content);

  INSERT INTO harness.http_calls (seq, url, timeout_ms) VALUES (v_row.seq, url, timeout_milliseconds);
  RETURN v_id;
END;
$stub$;

CREATE TABLE IF NOT EXISTS cron.job (
  jobid    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  jobname  text UNIQUE,
  schedule text,
  command  text
);

CREATE OR REPLACE FUNCTION cron.schedule(
  job_name text, schedule text, command text)
RETURNS bigint
LANGUAGE plpgsql
AS $stub$
BEGIN
  INSERT INTO cron.job (jobname, schedule, command) VALUES (job_name, schedule, command);
  RETURN 1;
END;
$stub$;

CREATE OR REPLACE FUNCTION cron.unschedule(p_jobid bigint)
RETURNS boolean
LANGUAGE plpgsql
AS $stub$
BEGIN
  DELETE FROM cron.job WHERE jobid = p_jobid;
  RETURN true;
END;
$stub$;

CREATE OR REPLACE FUNCTION public.fn_cron_safe_run(
  p_key bigint, p_sql text, p_timeout_ms int, p_job_label text)
RETURNS void
LANGUAGE plpgsql
AS $stub$
BEGIN
  PERFORM set_config('statement_timeout', p_timeout_ms::text, true);
  EXECUTE p_sql;
END;
$stub$;

-- ---------- dominio minimo de fornecedor ----------
DO $enum$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'supplier_raw_status') THEN
    CREATE TYPE public.supplier_raw_status AS ENUM
      ('pending','processing','processed','failed','skipped','quarantined');
  END IF;
END $enum$;

CREATE OR REPLACE FUNCTION public.fn_resolve_supplier(p_code text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $stub$
  SELECT 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid;
$stub$;

CREATE OR REPLACE FUNCTION public.fn_get_spot_access_key()
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $stub$
  SELECT 'stub-access-key';
$stub$;

CREATE TABLE IF NOT EXISTS public.products (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id        uuid NOT NULL,
  supplier_reference varchar,
  is_active          boolean NOT NULL DEFAULT true,
  name               text
);

CREATE TABLE IF NOT EXISTS public.supplier_products_raw (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id        uuid NOT NULL,
  supplier_reference varchar,
  raw_data           jsonb NOT NULL,
  status             public.supplier_raw_status NOT NULL DEFAULT 'pending',
  processed_at       timestamptz,
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, supplier_reference)
);

CREATE TABLE IF NOT EXISTS harness.process_result (
  ref     text PRIMARY KEY,
  success boolean NOT NULL
);

CREATE TABLE IF NOT EXISTS harness.ingest_calls (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid,
  feed   text,
  items  int
);

CREATE OR REPLACE FUNCTION public.fn_spot_process_ref(p_parent_ref text)
RETURNS jsonb
LANGUAGE plpgsql
AS $stub$
BEGIN
  PERFORM 1 FROM harness.process_result r WHERE r.ref = p_parent_ref AND NOT r.success;
  IF FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'stub_falhou', 'ref', p_parent_ref);
  END IF;
  RETURN jsonb_build_object('success', true, 'ref', p_parent_ref, 'variantes', 1);
END;
$stub$;

CREATE OR REPLACE FUNCTION public.fn_ingest_bronze_batch(
  p_supplier_code text, p_feed text, p_run_id uuid, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
AS $stub$
DECLARE
  v_sup uuid := public.fn_resolve_supplier(p_supplier_code);
  v_n   int;
  i     int;
BEGIN
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'harness ingest: p_items deve ser array jsonb';
  END IF;

  v_n := jsonb_array_length(p_items);
  INSERT INTO harness.ingest_calls (run_id, feed, items) VALUES (p_run_id, p_feed, v_n);

  FOR i IN 0..v_n - 1 LOOP
    INSERT INTO public.supplier_products_raw
      (supplier_id, supplier_reference, raw_data, status, processed_at)
    VALUES (v_sup, p_items->i->>'ProdReference', p_items->i, 'pending', NULL)
    ON CONFLICT (supplier_id, supplier_reference) DO UPDATE
       SET raw_data     = EXCLUDED.raw_data,
           status       = 'pending',
           processed_at = NULL,
           updated_at   = now();
  END LOOP;

  RETURN jsonb_build_object('fetched', v_n, 'upserted', v_n, 'skipped', 0, 'errors', 0);
END;
$stub$;
