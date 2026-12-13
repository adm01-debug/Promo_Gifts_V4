-- Rollback: supabase/rollbacks/20261213140000_rollback.sql
-- Feed `CustomizationTables` da SPOT (tabelas de preço de personalização) nunca teve
-- coleta agendada: `supplier_customization_raw` parou em 2026-06-23 com 327 linhas,
-- enquanto estoque/auth rodam a cada 30 min (`spot-stock-collect-dispatch/harvest`).
-- A UI de admin já alerta bronze parado >14 dias (`useSpotCustomizationStatus`), mas
-- não havia quem o mantivesse fresco — o alerta apontava para uma lacuna real.
--
-- Mesma mecânica do coletor de estoque (pg_net + Vault `SPOT_ACCESS_KEY`), com o
-- contrato verificado contra a API em 2026-12-13:
--   GET /api/v1SSL/AuthenticateClient?accessKey=<key>        -> {"Token":"..."}
--   GET /api/v1SSL/customizationtables?token=<t>&lang=PT     -> {"CustomizationTables":[299 itens]}
-- Cota do fornecedor: 22 chamadas/dia; este fluxo gasta 2 por semana (auth + fetch).
-- Log reutiliza `spot_stock_collect_log` com fases `cust_*`, então os jobs de estoque
-- (que filtram phase IN ('auth','stocks')) não são afetados.

-- O `upsert_supplier_customization_raw` em producao nao grava `content_hash` no INSERT, mas a
-- coluna e NOT NULL sem default: toda linha nova quebra com 23502. Nas linhas existentes o
-- ON CONFLICT compara um hash que nunca e atualizado, entao `status` volta a 'pending' em toda
-- reingestao (reprocessamento eterno no Gold). Correcao abaixo: persiste o hash e so reabre
-- o item quando o conteudo realmente muda.
CREATE OR REPLACE FUNCTION public.upsert_supplier_customization_raw(
  p_supplier_id uuid,
  p_table_code_option text,
  p_raw_data jsonb,
  p_table_code text DEFAULT NULL,
  p_customization_type text DEFAULT NULL,
  p_import_batch_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE v_id uuid; v_hash text;
BEGIN
  v_hash := encode(digest(p_raw_data::text,'sha256'),'hex');
  INSERT INTO supplier_customization_raw
    (supplier_id, table_code, table_code_option, customization_type, raw_data, content_hash, import_batch_id)
  VALUES (p_supplier_id,
          COALESCE(p_table_code, regexp_replace(p_table_code_option, '-[^-]+$', '')),
          p_table_code_option, p_customization_type, p_raw_data, v_hash, p_import_batch_id)
  ON CONFLICT (supplier_id, table_code_option) DO UPDATE SET
     raw_data           = EXCLUDED.raw_data,
     content_hash       = v_hash,
     customization_type = COALESCE(EXCLUDED.customization_type, supplier_customization_raw.customization_type),
     import_batch_id    = COALESCE(EXCLUDED.import_batch_id, supplier_customization_raw.import_batch_id),
     status             = CASE WHEN supplier_customization_raw.content_hash IS DISTINCT FROM v_hash
                               THEN 'pending'::supplier_raw_status ELSE supplier_customization_raw.status END,
     processed_at       = CASE WHEN supplier_customization_raw.content_hash IS DISTINCT FROM v_hash
                               THEN NULL ELSE supplier_customization_raw.processed_at END,
     process_errors     = CASE WHEN supplier_customization_raw.content_hash IS DISTINCT FROM v_hash
                               THEN NULL ELSE supplier_customization_raw.process_errors END,
     updated_at         = now()
  RETURNING id INTO v_id;
  RETURN v_id;
END $function$;

COMMENT ON FUNCTION public.upsert_supplier_customization_raw(uuid, text, jsonb, text, text, uuid) IS
  'Upsert do Bronze de personalizacao (grao = table_code_option). Persiste content_hash e so retorna o item a pending quando o conteudo muda.';

CREATE OR REPLACE FUNCTION public.fn_spot_customization_ingest(
  p_payload jsonb,
  p_import_batch_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_sid        uuid;
  v_batch      uuid := COALESCE(p_import_batch_id, gen_random_uuid());
  v_item       jsonb;
  v_opt        text;
  v_code       text;
  v_type       text;
  v_fetched    int := 0;
  v_upserted   int := 0;
  v_skipped    int := 0;
  v_errors     int := 0;
  v_errsample  jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_payload->'CustomizationTables') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'fn_spot_customization_ingest: payload sem array CustomizationTables';
  END IF;

  SELECT public.fn_resolve_supplier('STRICKER') INTO v_sid;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'CustomizationTables') LOOP
    v_fetched := v_fetched + 1;
    BEGIN
      v_opt := NULLIF(TRIM(v_item->>'TableCodeOption'), '');
      IF v_opt IS NULL THEN
        v_skipped := v_skipped + 1;
        IF jsonb_array_length(v_errsample) < 10 THEN
          v_errsample := v_errsample || jsonb_build_object('motivo', 'sem_table_code_option');
        END IF;
        CONTINUE;
      END IF;
      v_code := NULLIF(TRIM(COALESCE(v_item->>'TableCode', v_item->>'TableFullcode')), '');
      v_type := NULLIF(TRIM(v_item->>'CustomizationTypeName'), '');
      PERFORM public.upsert_supplier_customization_raw(v_sid, v_opt, v_item, v_code, v_type, v_batch);
      v_upserted := v_upserted + 1;
    EXCEPTION WHEN OTHERS THEN
      v_errors := v_errors + 1;
      IF jsonb_array_length(v_errsample) < 10 THEN
        v_errsample := v_errsample || jsonb_build_object('table_code_option', v_opt, 'erro', SQLERRM);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'fetched', v_fetched,
    'upserted', v_upserted,
    'skipped', v_skipped,
    'errors', v_errors,
    'error_samples', v_errsample,
    'import_batch_id', v_batch
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_spot_customization_ingest(jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_spot_customization_ingest(jsonb, uuid) TO service_role;
COMMENT ON FUNCTION public.fn_spot_customization_ingest(jsonb, uuid) IS
  'Ingere o feed CustomizationTables da SPOT no Bronze (grão = TableCodeOption) via upsert_supplier_customization_raw. Retorna contadores.';

CREATE OR REPLACE FUNCTION public.fn_spot_customization_sync_tick(p_force boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'net', 'vault', 'pg_temp'
AS $function$
DECLARE
  c_bronze_stale interval := interval '6 days';
  c_pending      interval := interval '45 minutes';
  v_sid     uuid;
  v_key     text;
  v_rec     record;
  v_token   text;
  v_sc      int;
  v_payload jsonb;
  v_req     bigint;
  v_log     bigint;
  v_last    timestamptz;
  v_result  jsonb;
BEGIN
  SELECT public.fn_resolve_supplier('STRICKER') INTO v_sid;
  SELECT max(updated_at) INTO v_last FROM public.supplier_customization_raw WHERE supplier_id = v_sid;

  -- 1) Colhe a resposta do fetch pendente e ingere.
  SELECT * INTO v_rec FROM public.spot_stock_collect_log
   WHERE phase = 'cust_fetch' AND status = 'pending' AND started_at > now() - c_pending
   ORDER BY id DESC LIMIT 1;
  IF FOUND THEN
    SELECT status_code, content::jsonb INTO v_sc, v_payload
      FROM net._http_response WHERE id = v_rec.net_request_id;
    IF v_sc IS NULL THEN
      RETURN jsonb_build_object('step', 'fetch_pendente', 'log_id', v_rec.id, 'at', now());
    END IF;
    IF v_sc IS DISTINCT FROM 200 OR jsonb_typeof(v_payload->'CustomizationTables') IS DISTINCT FROM 'array' THEN
      UPDATE public.spot_stock_collect_log
         SET status = 'error', finished_at = now(), http_status = v_sc,
             error_message = 'HTTP ' || v_sc || ' ao buscar customizationtables'
       WHERE id = v_rec.id;
      RETURN jsonb_build_object('step', 'fetch_erro', 'http_status', v_sc, 'at', now());
    END IF;
    v_result := public.fn_spot_customization_ingest(v_payload);
    UPDATE public.spot_stock_collect_log
       SET status = 'ok', finished_at = now(), http_status = v_sc,
           items_count = (v_result->>'fetched')::int,
           bronze_written = (v_result->>'upserted')::int,
           import_result = v_result
     WHERE id = v_rec.id;
    RETURN jsonb_build_object('step', 'ingerido', 'result', v_result, 'at', now());
  END IF;

  -- 2) Colhe o token do auth pendente.
  SELECT * INTO v_rec FROM public.spot_stock_collect_log
   WHERE phase = 'cust_auth' AND status = 'pending' AND started_at > now() - c_pending
   ORDER BY id DESC LIMIT 1;
  IF FOUND THEN
    SELECT status_code, content::jsonb INTO v_sc, v_payload
      FROM net._http_response WHERE id = v_rec.net_request_id;
    IF v_sc IS NULL THEN
      RETURN jsonb_build_object('step', 'auth_pendente', 'log_id', v_rec.id, 'at', now());
    END IF;
    v_token := NULLIF(v_payload->>'Token', '');
    IF v_sc <> 200 OR v_token IS NULL THEN
      UPDATE public.spot_stock_collect_log
         SET status = 'error', finished_at = now(), http_status = v_sc,
             error_message = 'HTTP ' || v_sc || ' sem Token na autenticacao SPOT'
       WHERE id = v_rec.id;
      RETURN jsonb_build_object('step', 'auth_erro', 'http_status', v_sc, 'at', now());
    END IF;
    UPDATE public.spot_stock_collect_log
       SET status = 'ok', finished_at = now(), http_status = v_sc
     WHERE id = v_rec.id;
    RETURN jsonb_build_object('step', 'auth_ok', 'at', now());
  END IF;

  -- 3) Bronze fresco e sem trabalho pendente: nada a fazer (economiza cota).
  IF NOT p_force AND v_last IS NOT NULL AND v_last > now() - c_bronze_stale THEN
    RETURN jsonb_build_object('step', 'fresco', 'bronze_updated_at', v_last, 'at', now());
  END IF;

  -- 4) Sem auth recente: dispara autenticação.
  IF NOT EXISTS (
    SELECT 1 FROM public.spot_stock_collect_log
     WHERE phase = 'cust_auth' AND status = 'ok' AND finished_at > now() - interval '2 hours'
  ) THEN
    v_key := public.fn_get_spot_access_key();
    IF v_key IS NULL OR length(v_key) = 0 THEN
      INSERT INTO public.spot_stock_collect_log (phase, status, error_message)
      VALUES ('cust_auth', 'error', 'SPOT_ACCESS_KEY ausente no Vault');
      RETURN jsonb_build_object('step', 'sem_chave', 'at', now());
    END IF;
    SELECT net.http_get(
      url := 'https://ws.spotgifts.com.br/api/v1SSL/AuthenticateClient?accessKey=' || v_key,
      timeout_milliseconds := 20000
    ) INTO v_req;
    INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
    VALUES ('cust_auth', 'pending', v_req) RETURNING id INTO v_log;
    RETURN jsonb_build_object('step', 'disparou_auth', 'log_id', v_log, 'at', now());
  END IF;

  -- 5) Auth já ok: dispara o fetch das tabelas de personalização.
  SELECT NULLIF(content::jsonb->>'Token', '') INTO v_token
    FROM net._http_response r
   WHERE r.id = (SELECT net_request_id FROM public.spot_stock_collect_log
                  WHERE phase = 'cust_auth' AND status = 'ok' AND finished_at > now() - interval '2 hours'
                  ORDER BY id DESC LIMIT 1);
  IF v_token IS NULL THEN
    RETURN jsonb_build_object('step', 'token_ausente', 'at', now());
  END IF;
  SELECT net.http_get(
    url := 'https://ws.spotgifts.com.br/api/v1SSL/customizationtables?token=' || v_token || '&lang=PT',
    timeout_milliseconds := 45000
  ) INTO v_req;
  INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
  VALUES ('cust_fetch', 'pending', v_req) RETURNING id INTO v_log;
  RETURN jsonb_build_object('step', 'disparou_fetch', 'log_id', v_log, 'at', now());
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_spot_customization_sync_tick(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_spot_customization_sync_tick(boolean) TO service_role;
COMMENT ON FUNCTION public.fn_spot_customization_sync_tick(boolean) IS
  'Tick do coletor semanal do feed SPOT CustomizationTables: auth -> fetch -> ingest, idempotente e cota-aware (2 chamadas/semana). p_force=true ignora o frescor do Bronze.';

-- Agendamento: domingo 04:00–05:50 UTC, de 10 em 10 min, para os três estágios
-- (auth, fetch, ingest) convergirem mesmo com latência do pg_net.
SELECT cron.unschedule('spot-cust-weekly-sync')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'spot-cust-weekly-sync');
SELECT cron.schedule(
  'spot-cust-weekly-sync',
  '*/10 4-5 * * 0',
  $$SELECT public.fn_cron_safe_run(311213::bigint, 'SELECT public.fn_spot_customization_sync_tick();', 120000, 'spot-cust-weekly')$$
);
