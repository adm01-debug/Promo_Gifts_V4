-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103212000_coleta_do_catalogo_spot_em_dois_passos.sql
-- Volta a rotina antiga, que nunca concluiu uma coleta. Os pedidos ja criados ficam para a pessoa decidir.
select cron.unschedule(jobid) from cron.job where jobname in ('spot-catalog-dispatch', 'spot-catalog-harvest');
drop function if exists public.fn_spot_catalog_collect_harvest(integer);
drop function if exists public.fn_spot_catalog_collect_dispatch(boolean);
drop function if exists public.fn_spot_catalog_promote_logged(uuid, integer);
CREATE OR REPLACE FUNCTION public.fn_spot_catalog_deactivate_absent(p_run_id uuid, p_items jsonb, p_min_ratio numeric DEFAULT 0.9)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_sup        uuid := public.fn_resolve_supplier('STRICKER');
  v_feed_refs  int;
  v_base_refs  int;
  v_deact      int := 0;
  v_react      int := 0;
BEGIN
  IF p_run_id IS NULL THEN
    RAISE EXCEPTION 'fn_spot_catalog_deactivate_absent: p_run_id obrigatorio';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'fn_spot_catalog_deactivate_absent: p_items deve ser array jsonb';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS pg_temp.spot_catalog_feed_ref (ref text PRIMARY KEY) ON COMMIT DROP;
  TRUNCATE pg_temp.spot_catalog_feed_ref;

  INSERT INTO pg_temp.spot_catalog_feed_ref (ref)
  SELECT DISTINCT btrim(e.item->>'ProdReference')
  FROM jsonb_array_elements(p_items) AS e(item)
  WHERE NULLIF(btrim(e.item->>'ProdReference'), '') IS NOT NULL
  ON CONFLICT DO NOTHING;

  SELECT count(*) INTO v_feed_refs FROM pg_temp.spot_catalog_feed_ref;

  SELECT count(DISTINCT spr.raw_data->>'ProdReference') INTO v_base_refs
  FROM public.supplier_products_raw spr
  WHERE spr.supplier_id = v_sup
    AND spr.raw_data->>'ProdReference' IS NOT NULL;

  -- TRAVA: feed truncado/parcial nunca desativa catalogo. 0 de 0 tambem barra.
  IF v_base_refs > 0
     AND v_feed_refs::numeric < ceil(v_base_refs * p_min_ratio) THEN
    RETURN jsonb_build_object(
      'skipped', 'feed_truncado',
      'feed_refs', v_feed_refs,
      'base_refs', v_base_refs,
      'min_ratio', p_min_ratio);
  END IF;

  WITH alvo AS (
    SELECT p.id, p.supplier_reference
    FROM public.products p
    WHERE p.supplier_id = v_sup
      AND COALESCE(p.is_active, true)
      AND p.supplier_reference IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM pg_temp.spot_catalog_feed_ref f WHERE f.ref = p.supplier_reference
      )
  ), upd AS (
    UPDATE public.products p
       SET is_active = false
      FROM alvo a
     WHERE p.id = a.id
    RETURNING p.supplier_reference
  ), hist AS (
    INSERT INTO public.spot_catalog_absent_log (run_id, supplier_reference, action)
    SELECT p_run_id, upd.supplier_reference, 'deactivated' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_deact FROM hist;

  -- Reativacao: so para produto que ESTE mecanismo desativou e que voltou ao feed.
  WITH voltaram AS (
    SELECT DISTINCT l.supplier_reference AS ref
    FROM public.spot_catalog_absent_log l
    WHERE l.action = 'deactivated'
      AND NOT EXISTS (
        SELECT 1 FROM public.spot_catalog_absent_log r
        WHERE r.action = 'reactivated'
          AND r.supplier_reference = l.supplier_reference
          AND r.detected_at > l.detected_at
      )
  ), alvo AS (
    SELECT p.id, p.supplier_reference
    FROM public.products p
    JOIN voltaram v ON v.ref = p.supplier_reference
    WHERE p.supplier_id = v_sup
      AND NOT COALESCE(p.is_active, true)
      AND EXISTS (
        SELECT 1 FROM pg_temp.spot_catalog_feed_ref f WHERE f.ref = p.supplier_reference
      )
  ), upd AS (
    UPDATE public.products p
       SET is_active = true
      FROM alvo a
     WHERE p.id = a.id
    RETURNING p.supplier_reference
  ), hist AS (
    INSERT INTO public.spot_catalog_absent_log (run_id, supplier_reference, action)
    SELECT p_run_id, upd.supplier_reference, 'reactivated' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_react FROM hist;

  RETURN jsonb_build_object(
    'desativados', v_deact,
    'reativados', v_react,
    'feed_refs', v_feed_refs,
    'base_refs', v_base_refs,
    'min_ratio', p_min_ratio
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_spot_catalog_collect_sync(p_force boolean DEFAULT false, p_promote integer DEFAULT 400)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'net', 'vault', 'pg_temp'
AS $function$
DECLARE
  v_run        uuid := gen_random_uuid();
  v_key        text;
  v_req        bigint;
  v_sc         int;
  v_body       text;
  v_token      text;
  v_payload    jsonb;
  v_items      jsonb;
  v_items_n    int;
  v_last_ok    timestamptz;
  v_ingest     jsonb;
  v_promote    jsonb;
  v_deact      jsonb := NULL;
  v_log        bigint;
  v_fresh      boolean := false;
  i            int;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_catalog_collect_sync')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  SELECT max(l.finished_at) INTO v_last_ok
  FROM public.spot_catalog_collect_log l
  WHERE l.phase = 'ingest' AND l.status = 'ok';

  v_fresh := (v_last_ok IS NOT NULL AND v_last_ok > now() - interval '20 hours');

  -- Download: no-op quando o catalogo ja foi ingerido nas ultimas 20h (salvo p_force).
  IF v_fresh AND NOT COALESCE(p_force, false) THEN
    v_promote := public.fn_spot_catalog_promote_pending(p_promote);
    RETURN jsonb_build_object(
      'skipped', 'catalogo_fresco',
      'ultimo_ok', v_last_ok,
      'promote', v_promote,
      'run_id', v_run,
      'at', now());
  END IF;

  v_key := public.fn_get_spot_access_key();
  IF v_key IS NULL OR length(v_key) = 0 THEN
    INSERT INTO public.spot_catalog_collect_log (run_id, phase, status, finished_at, error_message)
    VALUES (v_run, 'auth', 'error', now(), 'SPOT_ACCESS_KEY ausente no Vault')
    RETURNING id INTO v_log;
    RAISE EXCEPTION 'fn_spot_catalog_collect_sync: SPOT_ACCESS_KEY ausente no Vault';
  END IF;

  -- -- Fase 1: autenticacao (resposta chega no net._http_response) --
  v_req := net.http_get(
    url                  := 'https://ws.spotgifts.com.br/api/v1SSL/AuthenticateClient?accessKey=' || v_key,
    timeout_milliseconds := 30000);

  v_sc := NULL; v_body := NULL;
  FOR i IN 1..45 LOOP
    SELECT r.status_code, r.content INTO v_sc, v_body
    FROM net._http_response r WHERE r.id = v_req;
    EXIT WHEN FOUND;
    PERFORM pg_sleep(1);
  END LOOP;

  v_token := NULL;
  IF v_sc = 200 AND v_body IS NOT NULL THEN
    BEGIN
      v_token := (v_body::jsonb)->>'Token';
    EXCEPTION WHEN OTHERS THEN
      v_token := NULL;
    END;
  END IF;

  IF v_token IS NULL OR length(v_token) < 8 THEN
    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, http_status, net_request_id, bytes_received, error_message)
    VALUES (v_run, 'auth', 'error', now(), v_sc, v_req, length(COALESCE(v_body, '')),
            'autenticacao recusada: HTTP ' || COALESCE(v_sc::text, 'sem resposta')
            || ' ' || left(COALESCE(v_body, ''), 200))
    RETURNING id INTO v_log;
    RETURN jsonb_build_object('run_id', v_run, 'error', 'auth', 'http_status', v_sc, 'at', now());
  END IF;

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, http_status, net_request_id, bytes_received)
  VALUES (v_run, 'auth', 'ok', now(), v_sc, v_req, length(v_body));

  -- -- Fase 2: download do feed-mae (OptionalsComplete, ~31 MB) --
  v_req := net.http_get(
    url                  := 'https://ws.spotgifts.com.br/api/v1SSL/OptionalsComplete?token=' || v_token || '&lang=PT',
    timeout_milliseconds := 180000);

  v_sc := NULL; v_body := NULL;
  FOR i IN 1..300 LOOP
    SELECT r.status_code, r.content INTO v_sc, v_body
    FROM net._http_response r WHERE r.id = v_req;
    EXIT WHEN FOUND;
    PERFORM pg_sleep(1);
  END LOOP;

  v_payload := NULL;
  IF v_sc = 200 AND v_body IS NOT NULL THEN
    BEGIN
      v_payload := v_body::jsonb;
    EXCEPTION WHEN OTHERS THEN
      v_payload := NULL;
    END;
  END IF;

  IF v_payload IS NULL
     OR jsonb_typeof(v_payload->'OptionalsComplete') IS DISTINCT FROM 'array'
     OR COALESCE((v_payload->>'ErrorCode')::int, 0) <> 0 THEN
    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, http_status, net_request_id, bytes_received, error_message)
    VALUES (v_run, 'fetch', 'error', now(), v_sc, v_req, length(COALESCE(v_body, '')),
            'payload de catalogo invalido: HTTP ' || COALESCE(v_sc::text, 'sem resposta')
            || ' ErrorCode=' || COALESCE(v_payload->>'ErrorCode', '?')
            || ' ' || left(COALESCE(v_body, ''), 200))
    RETURNING id INTO v_log;
    RETURN jsonb_build_object('run_id', v_run, 'error', 'fetch', 'http_status', v_sc, 'at', now());
  END IF;

  v_items   := v_payload->'OptionalsComplete';
  v_items_n := jsonb_array_length(v_items);

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, http_status, net_request_id, items_count, bytes_received, result)
  VALUES (v_run, 'fetch', 'ok', now(), v_sc, v_req, v_items_n, length(v_body),
          jsonb_build_object('count_reported', v_payload->>'Count', 'language', v_payload->>'Language'));

  -- -- Fase 3: Bronze (hash decide o que volta para 'pending') --
  v_ingest := public.fn_ingest_bronze_batch('STRICKER', 'products', v_run, v_items);

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, items_count, result)
  VALUES (v_run, 'ingest', 'ok', now(), v_items_n, v_ingest)
  RETURNING id INTO v_log;

  -- -- Fase 4: pendentes -> Prata + Ouro --
  v_promote := public.fn_spot_catalog_promote_pending(p_promote);

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, result)
  VALUES (v_run, 'promote', 'ok', now(), v_promote);

  -- -- Fase 5: produto ausente do feed = descontinuado no fornecedor --
  BEGIN
    v_deact := public.fn_spot_catalog_deactivate_absent(v_run, v_items, 0.9);

    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, result)
    VALUES (v_run, 'deactivate', CASE WHEN v_deact ? 'skipped' THEN 'skipped' ELSE 'ok' END, now(), v_deact);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, error_message)
    VALUES (v_run, 'deactivate', 'error', now(), SQLERRM);
  END;

  RETURN jsonb_build_object(
    'run_id', v_run,
    'feed_count', v_items_n,
    'ingest', v_ingest,
    'promote', v_promote,
    'deactivate', v_deact,
    'at', now());
END;
$function$;

select cron.schedule('spot-catalog-daily-sync', '15 * * * *',
  $c$SELECT public.fn_cron_safe_run(311214::bigint, 'SELECT public.fn_spot_catalog_collect_sync();', 900000, 'spot-catalog-sync');$c$);
commit;
