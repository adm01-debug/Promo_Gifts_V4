-- Rollback: 20261220130000_medallion_0_1_estoque_spot_bronze_prata_ouro
-- Devolve as 3 funcoes a definicao VIVA de producao lida em 10/12/2026 (md5 de pg_get_functiondef:
--   fn_import_stock_from_spot(jsonb) b05d74ceac6b7a291fba134caffa8f82
--   fn_spot_stock_fast_sync()        298d558edf65f78c2f73ad1c356af141
--   fn_spot_stock_collect_harvest()  0da48ab31ccf4c028d1a789f3f9c937c)
-- e a ACL anterior (fn_import_stock_from_spot volta a ter EXECUTE para anon e authenticated, como estava),
-- e remove so as 2 funcoes novas (codigo, sem dado). As colunas stock_synced_at ficam (aditivas, nullable,
-- compartilhadas com o Bloco 0.2). ATENCAO: voltar a esta versao religa o ping-pong do estoque SPOT.

-- fn_spot_stock_collect_harvest()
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
$function$;

-- fn_spot_stock_fast_sync()
CREATE OR REPLACE FUNCTION public.fn_spot_stock_fast_sync()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_sid      CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_vss      int := 0;
  v_variants int := 0;
  v_fixed    int := 0;
  v_bronze_at timestamptz;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_fast_sync')::bigint) THEN
    RETURN jsonb_build_object('skipped','lock_ocupado','synced_at',now());
  END IF;

  -- GUARD bronze velho: sem escrita de estoque SPOT no bronze nas últimas 6h,
  -- não regrava VSS/Gold com now() nem marca sucesso: a exceção faz
  -- fn_cron_safe_run/pg_cron registrarem a falha do job.
  -- Carimbos de escrita: stock_synced_at (upsert_supplier_stock_raw,
  -- fn_import_stock_from_spot) e stock_data->>'_updated_at'
  -- (fn_upsert_stocks_bulk_spot, usado pelo n8n "SPOT - ATUALIZAÇÃO ESTOQUE").
  SELECT GREATEST(
           max(stock_synced_at),
           max(CASE WHEN stock_data->>'_updated_at' ~ '^\d{4}-\d{2}-\d{2}'
                    THEN (stock_data->>'_updated_at')::timestamptz END))
    INTO v_bronze_at
    FROM supplier_products_raw
   WHERE supplier_id=v_sid AND stock_data IS NOT NULL AND stock_data?'Quantity';
  IF v_bronze_at IS NULL OR v_bronze_at < now() - interval '6 hours' THEN
    RAISE EXCEPTION 'fn_spot_stock_fast_sync: estoque SPOT no bronze desatualizado (ultima escrita: %, limite 6h) — feed SPOT (n8n) parado; nada foi regravado', COALESCE(v_bronze_at::text,'nunca')
      USING ERRCODE = 'P0001',
            HINT = 'Reativar o feed de estoque SPOT no n8n (workflow xOzV2EOv3uJUgKyJ) e conferir que ele grava no bronze.';
  END IF;

  -- PASSO 1: Bronze → VSS (6 janelas brutas, sem filtro — auditoria)
  WITH bronze AS (
    SELECT spr.supplier_sku AS sku,
      COALESCE((spr.stock_data->>'Quantity')::int,0) AS qty,
      NULLIF(spr.stock_data->>'NextQuantity1','')::int AS nq1, NULLIF(spr.stock_data->>'NextDate1','')::date AS nd1,
      NULLIF(spr.stock_data->>'NextQuantity2','')::int AS nq2, NULLIF(spr.stock_data->>'NextDate2','')::date AS nd2,
      NULLIF(spr.stock_data->>'NextQuantity3','')::int AS nq3, NULLIF(spr.stock_data->>'NextDate3','')::date AS nd3,
      NULLIF(spr.stock_data->>'NextQuantity4','')::int AS nq4, NULLIF(spr.stock_data->>'NextDate4','')::date AS nd4,
      NULLIF(spr.stock_data->>'NextQuantity5','')::int AS nq5, NULLIF(spr.stock_data->>'NextDate5','')::date AS nd5,
      NULLIF(spr.stock_data->>'NextQuantity6','')::int AS nq6, NULLIF(spr.stock_data->>'NextDate6','')::date AS nd6
    FROM supplier_products_raw spr
    WHERE spr.supplier_id=v_sid AND spr.stock_data IS NOT NULL AND spr.stock_data?'Quantity'
  )
  UPDATE variant_supplier_sources vss
  SET quantity=b.qty, stock_main_warehouse=b.qty,
      next_quantity_1=b.nq1, next_date_1=b.nd1, next_quantity_2=b.nq2, next_date_2=b.nd2,
      next_quantity_3=b.nq3, next_date_3=b.nd3, next_quantity_4=b.nq4, next_date_4=b.nd4,
      next_quantity_5=b.nq5, next_date_5=b.nd5, next_quantity_6=b.nq6, next_date_6=b.nd6,
      source='bronze_spot', last_synced_at=now(), updated_at=now()
  FROM bronze b WHERE vss.supplier_sku=b.sku AND vss.supplier_id=v_sid;
  GET DIAGNOSTICS v_vss = ROW_COUNT;

  -- PASSO 2: Bronze → PV (GOLD) com GUARD: só datas > CURRENT_DATE chegam ao Gold
  PERFORM set_config('app.bulk_import_mode','true',true);
  WITH bronze AS (
    SELECT supplier_sku AS sku,
           COALESCE((stock_data->>'Quantity')::int,0) AS qty,
           -- Guard anti-stale: datas passadas → NULL no PV (VSS mantém o bruto)
           CASE WHEN NULLIF(stock_data->>'NextDate1','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextQuantity1','')::int ELSE NULL END AS nq1,
           CASE WHEN NULLIF(stock_data->>'NextDate1','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextDate1','')::date    ELSE NULL END AS nd1,
           CASE WHEN NULLIF(stock_data->>'NextDate2','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextQuantity2','')::int ELSE NULL END AS nq2,
           CASE WHEN NULLIF(stock_data->>'NextDate2','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextDate2','')::date    ELSE NULL END AS nd2,
           CASE WHEN NULLIF(stock_data->>'NextDate3','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextQuantity3','')::int ELSE NULL END AS nq3,
           CASE WHEN NULLIF(stock_data->>'NextDate3','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextDate3','')::date    ELSE NULL END AS nd3,
           CASE WHEN NULLIF(stock_data->>'NextDate4','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextQuantity4','')::int ELSE NULL END AS nq4,
           CASE WHEN NULLIF(stock_data->>'NextDate4','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextDate4','')::date    ELSE NULL END AS nd4,
           CASE WHEN NULLIF(stock_data->>'NextDate5','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextQuantity5','')::int ELSE NULL END AS nq5,
           CASE WHEN NULLIF(stock_data->>'NextDate5','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextDate5','')::date    ELSE NULL END AS nd5,
           CASE WHEN NULLIF(stock_data->>'NextDate6','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextQuantity6','')::int ELSE NULL END AS nq6,
           CASE WHEN NULLIF(stock_data->>'NextDate6','')::date > CURRENT_DATE
                THEN NULLIF(stock_data->>'NextDate6','')::date    ELSE NULL END AS nd6
    FROM supplier_products_raw
    WHERE supplier_id=v_sid AND stock_data IS NOT NULL AND stock_data?'Quantity'
  )
  UPDATE product_variants pv
  SET stock_quantity  = b.qty,
      next_quantity_1 = b.nq1, next_date_1 = b.nd1,
      next_quantity_2 = b.nq2, next_date_2 = b.nd2,
      next_quantity_3 = b.nq3, next_date_3 = b.nd3,
      next_quantity_4 = b.nq4, next_date_4 = b.nd4,
      next_quantity_5 = b.nq5, next_date_5 = b.nd5,
      next_quantity_6 = b.nq6, next_date_6 = b.nd6,
      last_sync_at    = now()
  FROM bronze b
  WHERE pv.supplier_sku=b.sku AND pv.is_active=true
    AND (pv.stock_quantity  IS DISTINCT FROM b.qty
      OR pv.next_quantity_1 IS DISTINCT FROM b.nq1 OR pv.next_date_1 IS DISTINCT FROM b.nd1
      OR pv.next_quantity_2 IS DISTINCT FROM b.nq2 OR pv.next_date_2 IS DISTINCT FROM b.nd2
      OR pv.next_quantity_3 IS DISTINCT FROM b.nq3 OR pv.next_date_3 IS DISTINCT FROM b.nd3
      OR pv.next_quantity_4 IS DISTINCT FROM b.nq4 OR pv.next_date_4 IS DISTINCT FROM b.nd4
      OR pv.next_quantity_5 IS DISTINCT FROM b.nq5 OR pv.next_date_5 IS DISTINCT FROM b.nd5
      OR pv.next_quantity_6 IS DISTINCT FROM b.nq6 OR pv.next_date_6 IS DISTINCT FROM b.nd6);
  GET DIAGNOSTICS v_variants = ROW_COUNT;

  -- PASSO 3: is_stockout
  UPDATE products p SET is_stockout=(p.stock_quantity<=0),updated_at=now()
  WHERE p.supplier_id=v_sid AND p.is_active=true
    AND p.is_stockout IS DISTINCT FROM (p.stock_quantity<=0);
  GET DIAGNOSTICS v_fixed = ROW_COUNT;

  RETURN jsonb_build_object(
    'vss_updated',v_vss,'variants_updated',v_variants,'stockout_corrected',v_fixed,
    'source','bronze_spot',
    'guard_pv','datas_passadas_NAO_propagadas_ao_gold',
    'fixes',jsonb_build_array('B03','B05','FINAL-01-GUARD'), 'janelas_pv',6, 'synced_at',now()
  );
END;
$function$;

-- fn_import_stock_from_spot(jsonb)
CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
 RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_stock         JSONB;
    v_processed     INTEGER := 0;
    v_updated       INTEGER := 0;
    v_created       INTEGER := 0;
    v_skipped       INTEGER := 0;
    v_errors        INTEGER := 0;
    v_bronze_closed INTEGER := 0;
    v_supplier_id   UUID;
    v_variant_id    UUID;
    v_sku           TEXT;
    v_error_skus    TEXT[] := '{}';
    v_skipped_skus  TEXT[] := '{}';
BEGIN
    SELECT id INTO v_supplier_id
    FROM suppliers
    WHERE code = 'STRICKER' OR code = 'SPOT'
       OR name ILIKE '%spot%' OR name ILIKE '%stricker%'
    LIMIT 1;

    IF v_supplier_id IS NULL THEN
        RAISE EXCEPTION 'Fornecedor SPOT/Stricker não encontrado';
    END IF;

    FOR v_stock IN SELECT * FROM jsonb_array_elements(p_stocks)
    LOOP
        v_processed := v_processed + 1;
        v_sku := v_stock->>'Sku';

        BEGIN
            -- FIX B12: UPDATE com 6 janelas (antes tinha só 3)
            UPDATE variant_supplier_sources
            SET
                quantity        = COALESCE((v_stock->>'Quantity')::INTEGER, 0),
                -- Janelas 1-3 (antes existiam)
                next_quantity_1 = NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0),
                next_date_1     = NULLIF(v_stock->>'NextDate1', '')::DATE,
                next_quantity_2 = NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0),
                next_date_2     = NULLIF(v_stock->>'NextDate2', '')::DATE,
                next_quantity_3 = NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0),
                next_date_3     = NULLIF(v_stock->>'NextDate3', '')::DATE,
                -- FIX B12: Janelas 4-6 (antes ausentes)
                next_quantity_4 = NULLIF((v_stock->>'NextQuantity4')::INTEGER, 0),
                next_date_4     = NULLIF(v_stock->>'NextDate4', '')::DATE,
                next_quantity_5 = NULLIF((v_stock->>'NextQuantity5')::INTEGER, 0),
                next_date_5     = NULLIF(v_stock->>'NextDate5', '')::DATE,
                next_quantity_6 = NULLIF((v_stock->>'NextQuantity6')::INTEGER, 0),
                next_date_6     = NULLIF(v_stock->>'NextDate6', '')::DATE,
                last_synced_at  = NOW(),
                sync_status     = 'synced',
                sync_error      = NULL,
                source          = 'spot_api',
                raw_data        = v_stock,
                updated_at      = NOW()
            WHERE supplier_sku = v_sku
              AND supplier_id  = v_supplier_id;

            IF FOUND THEN
                -- FIX B12: também propagar janelas 1-3 para product_variants
                UPDATE product_variants pv
                SET
                    stock_quantity  = COALESCE((v_stock->>'Quantity')::INTEGER, 0),
                    next_quantity_1 = NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0),
                    next_date_1     = NULLIF(v_stock->>'NextDate1', '')::DATE,
                    next_quantity_2 = NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0),
                    next_date_2     = NULLIF(v_stock->>'NextDate2', '')::DATE,
                    next_quantity_3 = NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0),
                    next_date_3     = NULLIF(v_stock->>'NextDate3', '')::DATE,
                    last_sync_at    = NOW()
                WHERE pv.supplier_sku = v_sku
                  AND pv.is_active    = true;

                v_updated := v_updated + 1;
            ELSE
                SELECT id INTO v_variant_id
                FROM product_variants
                WHERE sku = v_sku OR supplier_sku = v_sku
                LIMIT 1;

                IF v_variant_id IS NOT NULL THEN
                    INSERT INTO variant_supplier_sources (
                        organization_id, variant_id, supplier_id, supplier_sku,
                        quantity,
                        next_quantity_1, next_date_1,
                        next_quantity_2, next_date_2,
                        next_quantity_3, next_date_3,
                        next_quantity_4, next_date_4,
                        next_quantity_5, next_date_5,
                        next_quantity_6, next_date_6,
                        pack_quantity, min_qty_1, min_order_qty,
                        is_active, is_preferred, priority,
                        source, sync_status, last_synced_at, raw_data, sale_multiplier
                    ) VALUES (
                        '5db5aee1-064b-4ef4-9193-345dcd8274ea',
                        v_variant_id, v_supplier_id, v_sku,
                        COALESCE((v_stock->>'Quantity')::INTEGER, 0),
                        NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0),
                        NULLIF(v_stock->>'NextDate1', '')::DATE,
                        NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0),
                        NULLIF(v_stock->>'NextDate2', '')::DATE,
                        NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0),
                        NULLIF(v_stock->>'NextDate3', '')::DATE,
                        NULLIF((v_stock->>'NextQuantity4')::INTEGER, 0),
                        NULLIF(v_stock->>'NextDate4', '')::DATE,
                        NULLIF((v_stock->>'NextQuantity5')::INTEGER, 0),
                        NULLIF(v_stock->>'NextDate5', '')::DATE,
                        NULLIF((v_stock->>'NextQuantity6')::INTEGER, 0),
                        NULLIF(v_stock->>'NextDate6', '')::DATE,
                        1, 1, 1, true, true, 1,
                        'spot_api', 'synced', NOW(), v_stock, 1
                    )
                    ON CONFLICT (organization_id, variant_id, supplier_id)
                    DO UPDATE SET
                        quantity        = EXCLUDED.quantity,
                        next_quantity_1 = EXCLUDED.next_quantity_1, next_date_1 = EXCLUDED.next_date_1,
                        next_quantity_2 = EXCLUDED.next_quantity_2, next_date_2 = EXCLUDED.next_date_2,
                        next_quantity_3 = EXCLUDED.next_quantity_3, next_date_3 = EXCLUDED.next_date_3,
                        next_quantity_4 = EXCLUDED.next_quantity_4, next_date_4 = EXCLUDED.next_date_4,
                        next_quantity_5 = EXCLUDED.next_quantity_5, next_date_5 = EXCLUDED.next_date_5,
                        next_quantity_6 = EXCLUDED.next_quantity_6, next_date_6 = EXCLUDED.next_date_6,
                        last_synced_at  = NOW(), sync_status = 'synced',
                        raw_data        = EXCLUDED.raw_data, updated_at = NOW();

                    v_created := v_created + 1;
                ELSE
                    v_skipped := v_skipped + 1;
                    v_skipped_skus := array_append(v_skipped_skus, v_sku);
                END IF;
            END IF;

        EXCEPTION WHEN OTHERS THEN
            v_errors := v_errors + 1;
            v_error_skus := array_append(v_error_skus, v_sku || ': ' || SQLERRM);
            CONTINUE;
        END;
    END LOOP;

    -- Fechar ciclo de vida Bronze
    UPDATE public.supplier_products_raw
    SET stock_status    = 'processed'::supplier_raw_status,
        stock_synced_at = now()
    WHERE supplier_id = v_supplier_id
      AND stock_status IS DISTINCT FROM 'processed'::supplier_raw_status;
    GET DIAGNOSTICS v_bronze_closed = ROW_COUNT;

    RETURN QUERY SELECT
        v_processed, v_updated, v_created, v_skipped, v_errors,
        jsonb_build_object(
            'error_skus',        to_jsonb(v_error_skus[1:10]),
            'skipped_skus_sample', to_jsonb(v_skipped_skus[1:10]),
            'supplier_id',       v_supplier_id,
            'bronze_closed',     v_bronze_closed,
            'fix_b12',           '6_janelas_n8n_path_alinhado_com_pg_cron'
        );
END;
$function$;

DROP FUNCTION IF EXISTS public.fn_spot_ingest_stocks_to_bronze(jsonb);
DROP FUNCTION IF EXISTS public.fn_spot_safe_date(text);

-- ACL anterior: PUBLIC sem acesso; fast_sync e harvest so postgres/service_role; fn_import tambem anon/authenticated.
REVOKE ALL ON FUNCTION public.fn_spot_stock_fast_sync() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_import_stock_from_spot(jsonb) FROM PUBLIC;
DO $acl$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.fn_spot_stock_fast_sync()', 'public.fn_spot_stock_collect_harvest()'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', f);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', f);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END IF;
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO postgres', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO postgres;
END
$acl$;
