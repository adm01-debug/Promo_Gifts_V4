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
$function$
