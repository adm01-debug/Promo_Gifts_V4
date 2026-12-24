-- Superfície mínima usada por fn_spot_customization_ingest / upsert_supplier_customization_raw.
-- O teste aplica a migration real do repositório depois desta fixture.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY,
  code text UNIQUE NOT NULL,
  name text
);

CREATE TYPE public.supplier_raw_status AS ENUM ('pending','processing','success','error','skipped');

CREATE TABLE public.supplier_customization_raw (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  table_code text,
  table_code_option text NOT NULL,
  customization_type text,
  raw_data jsonb NOT NULL,
  content_hash text NOT NULL,
  status public.supplier_raw_status NOT NULL DEFAULT 'pending',
  source_channel text,
  import_batch_id uuid,
  imported_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  process_errors jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, table_code_option)
);

CREATE FUNCTION public.fn_resolve_supplier(p_code text) RETURNS uuid
LANGUAGE plpgsql STABLE AS $$
DECLARE v uuid;
BEGIN
  SELECT id INTO v FROM public.suppliers WHERE code = p_code;
  IF v IS NULL THEN RAISE EXCEPTION 'Fornecedor % nao encontrado', p_code; END IF;
  RETURN v;
END $$;

CREATE FUNCTION public.upsert_supplier_customization_raw(
  p_supplier_id uuid, p_table_code_option text, p_raw_data jsonb,
  p_table_code text DEFAULT NULL, p_customization_type text DEFAULT NULL,
  p_import_batch_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public','extensions' AS $$
DECLARE v_id uuid; v_hash text;
BEGIN
  v_hash := encode(digest(p_raw_data::text,'sha256'),'hex');
  INSERT INTO public.supplier_customization_raw
    (supplier_id, table_code, table_code_option, customization_type, raw_data, import_batch_id)
  VALUES (p_supplier_id,
          COALESCE(p_table_code, regexp_replace(p_table_code_option, '-[^-]+$', '')),
          p_table_code_option, p_customization_type, p_raw_data, p_import_batch_id)
  ON CONFLICT (supplier_id, table_code_option) DO UPDATE SET
     raw_data           = EXCLUDED.raw_data,
     customization_type = COALESCE(EXCLUDED.customization_type, public.supplier_customization_raw.customization_type),
     import_batch_id    = COALESCE(EXCLUDED.import_batch_id, public.supplier_customization_raw.import_batch_id),
     status             = CASE WHEN public.supplier_customization_raw.content_hash IS DISTINCT FROM v_hash
                               THEN 'pending'::public.supplier_raw_status ELSE public.supplier_customization_raw.status END,
     updated_at         = now()
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

INSERT INTO public.suppliers (id, code, name)
VALUES ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0','STRICKER','Spot | Stricker');

-- Papeis do Supabase referenciados pelos GRANT/REVOKE das migrations.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN CREATE ROLE authenticator NOLOGIN; END IF;
END $$;

-- Superficies de pg_net / cron / vault usadas pela migration (stubs, rede indisponivel).
CREATE SCHEMA IF NOT EXISTS net;
CREATE SCHEMA IF NOT EXISTS cron;
CREATE SCHEMA IF NOT EXISTS vault;

CREATE TABLE IF NOT EXISTS net._http_response (
  id bigint PRIMARY KEY,
  status_code integer,
  content text,
  headers jsonb,
  timed_out boolean
);
CREATE FUNCTION net.http_get(url text, timeout_milliseconds integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;

CREATE TABLE IF NOT EXISTS cron.job (
  jobid bigserial PRIMARY KEY,
  jobname text,
  schedule text,
  command text
);
CREATE FUNCTION cron.schedule(job_name text, schedule text, command text) RETURNS bigint
LANGUAGE sql AS $$ SELECT 1::bigint $$;
CREATE FUNCTION cron.unschedule(job_name text) RETURNS boolean
LANGUAGE sql AS $$ SELECT true $$;

CREATE TABLE IF NOT EXISTS public.spot_stock_collect_log (
  id bigserial PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  phase text NOT NULL,
  status text NOT NULL,
  http_status integer,
  net_request_id bigint,
  items_count integer,
  bytes_received integer,
  import_result jsonb,
  error_message text,
  bronze_written integer
);

CREATE FUNCTION public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)
RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('key', p_key) $$;

CREATE TABLE IF NOT EXISTS public.test_spot_key (access_key text);
CREATE FUNCTION public.fn_get_spot_access_key() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT access_key FROM public.test_spot_key LIMIT 1 $$;
