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
$function$
