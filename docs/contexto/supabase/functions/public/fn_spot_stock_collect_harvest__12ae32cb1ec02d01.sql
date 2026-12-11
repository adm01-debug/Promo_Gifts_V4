CREATE OR REPLACE FUNCTION public.fn_spot_stock_collect_harvest()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'net', 'vault', 'pg_temp'
AS $function$
DECLARE
  rec            record;
  v_sc           int;
  v_body         text;
  v_token        text;
  v_payload      jsonb;
  v_items        int;
  v_req          bigint;
  v_import       jsonb;
  v_auth_ok      int := 0;
  v_auth_err     int := 0;
  v_stocks_ok    int := 0;
  v_stocks_err   int := 0;
  v_wait         int := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_collect_harvest')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  -- ── Fase 1: respostas de autenticacao pendentes ──
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
    FROM public.spot_stock_collect_log l
    WHERE l.phase = 'auth' AND l.status = 'pending'
      AND l.started_at > now() - interval '60 minutes'
    ORDER BY l.id
    LIMIT 5
  LOOP
    SELECT status_code, content
    INTO v_sc, v_body
    FROM net._http_response
    WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_token := NULL;
    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        v_token   := v_payload->>'Token';
      EXCEPTION WHEN OTHERS THEN
        v_token := NULL;
      END;
    END IF;

    IF v_token IS NULL OR length(v_token) < 8 THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')),
          error_message = 'autenticacao recusada: HTTP ' || COALESCE(v_sc::text, '?')
                          || ' ' || left(COALESCE(v_body, ''), 200)
      WHERE id = rec.log_id;
      v_auth_err := v_auth_err + 1;
      CONTINUE;
    END IF;

    UPDATE public.spot_stock_collect_log
    SET status = 'ok', finished_at = now(), http_status = v_sc,
        bytes_received = length(v_body)
    WHERE id = rec.log_id;
    v_auth_ok := v_auth_ok + 1;

    -- Leitura de estoque com o token de sessao
    SELECT net.http_get(
      url                  := 'https://ws.spotgifts.com.br/api/v1SSL/stocks?token=' || v_token || '&lang=PT',
      timeout_milliseconds := 60000
    ) INTO v_req;

    INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
    VALUES ('stocks', 'pending', v_req);
  END LOOP;

  -- ── Fase 2: respostas de estoque pendentes ──
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
    FROM public.spot_stock_collect_log l
    WHERE l.phase = 'stocks' AND l.status = 'pending'
      AND l.started_at > now() - interval '60 minutes'
    ORDER BY l.id
    LIMIT 3
  LOOP
    SELECT status_code, content
    INTO v_sc, v_body
    FROM net._http_response
    WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_payload := NULL;
    v_items   := 0;

    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        IF jsonb_typeof(v_payload->'Stocks') = 'array' THEN
          v_items := jsonb_array_length(v_payload->'Stocks');
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_payload := NULL;
      END;
    END IF;

    IF v_payload IS NULL OR v_items = 0 THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')),
          items_count = v_items,
          error_message = 'payload de estoque invalido: HTTP ' || COALESCE(v_sc::text, '?')
                          || ' ' || left(COALESCE(v_body, ''), 200)
      WHERE id = rec.log_id;
      v_stocks_err := v_stocks_err + 1;
      CONTINUE;
    END IF;

    -- Importacao real: bronze -> VSS -> product_variants.
    -- fn_import_stock_from_spot devolve TABLE(...), nao jsonb: to_jsonb(r) converte a linha.
    -- Bloco com EXCEPTION: falha na importacao desfaz so a importacao (subtransacao),
    -- grava o erro na linha do log e deixa o ciclo seguir, em vez de abortar o harvest inteiro.
    BEGIN
      SELECT to_jsonb(r) INTO v_import
      FROM public.fn_import_stock_from_spot(v_payload->'Stocks') r;

      UPDATE public.spot_stock_collect_log
      SET status = 'ok', finished_at = now(), http_status = v_sc,
          bytes_received = length(v_body), items_count = v_items,
          import_result = v_import
      WHERE id = rec.log_id;

      -- Fecha a cadeia: apos importar, propaga bronze -> gold sem esperar o cron.
      BEGIN
        PERFORM public.fn_spot_stock_fast_sync();
      EXCEPTION WHEN OTHERS THEN
        INSERT INTO public.spot_stock_collect_log (phase, status, finished_at, error_message)
        VALUES ('import', 'error', now(), 'fn_spot_stock_fast_sync: ' || SQLERRM);
      END;

      v_stocks_ok := v_stocks_ok + 1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')), items_count = v_items,
          error_message = 'importacao falhou (' || SQLSTATE || '): ' || left(SQLERRM, 500)
      WHERE id = rec.log_id;
      v_stocks_err := v_stocks_err + 1;
    END;
  END LOOP;

  -- Respostas antigas de servidor ficam marcadas para nao travar a fila
  UPDATE public.spot_stock_collect_log
  SET status = 'error', finished_at = now(),
      error_message = COALESCE(error_message, 'sem resposta do pg_net (timeout)')
  WHERE status = 'pending'
    AND started_at < now() - interval '60 minutes';

  RETURN jsonb_build_object(
    'auth_ok', v_auth_ok,
    'auth_err', v_auth_err,
    'stocks_ok', v_stocks_ok,
    'stocks_err', v_stocks_err,
    'waiting', v_wait,
    'at', now()
  );
END;
$function$
