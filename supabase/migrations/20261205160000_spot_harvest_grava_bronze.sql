-- ════════════════════════════════════════════════════════════════════════════
-- SPOT — a coleta horaria (pg_net) passa a gravar o ESTOQUE no bronze
--
-- Causa (verificada em producao em 2026-12-05):
--   1. `fn_spot_stock_collect_harvest()` fazia
--        v_import := public.fn_import_stock_from_spot(v_payload->'Stocks');
--      e a funcao devolve TABLE(...). Em plpgsql isso e o *texto* da linha
--      ("(3776,3468,0,308,0,\"{...}\")") atribuido a um jsonb →
--        22P02 invalid input syntax for type json: Token "(" is invalid
--      Todo harvest que recebia resposta morria nessa linha.
--
--   2. `fn_import_stock_from_spot` NAO escreve em `supplier_products_raw`
--      (o bronze). Ela grava em `variant_supplier_sources` /
--      `product_variants` e, no fim, só carimba `stock_synced_at` das linhas
--      bronze (sem `stock_data`). Resultado: a unica fonte que o
--      `fn_spot_stock_fast_sync` sabe ler — `stock_data->>'Quantity'` — nunca
--      era atualizada pela coleta automatica; o estoque do site dependia do
--      n8n (parado) e congelava.
--
--   3. O carimbo de bronze de `fn_import_stock_from_spot` marcava
--      `stock_status='processed'` em TODAS as linhas do fornecedor, inclusive
--      nas que nao casaram com o payload (SKU pai "11103"). Em 2026-12-05
--      havia 1 linha de pai ja processada sem estoque.
--
-- Correcao:
--   A. harvest chama a RPC oficial `upsert_supplier_stock_raw()` por SKU —
--      mesmo caminho do n8n: grava `stock_data`, `stock_hash`,
--      `stock_synced_at`, marca `pending` e deixa o bronze fechado pelo
--      `fn_import_stock_from_spot`. Nenhuma tabela nova, nenhum parser novo.
--   B. o resultado TABLE e materializado com `PERFORM public.fn_import_stock_from_spot(...)`.
--   C. o carimbo de bronze passa a exigir `stock_data IS NOT NULL` e passa a
--      escrever `stock_processed_at` (a coluna existe desde 20260605191823).
--
-- Idempotente: `CREATE OR REPLACE`, `ADD COLUMN IF NOT EXISTS`.
-- Rollback: `supabase/rollbacks/20261205160000_spot_harvest_grava_bronze.sql`.
-- ════════════════════════════════════════════════════════════════════════════

-- ────────────────────────────────────────────────────────────────────────────
-- 0. Trilha de auditoria: quantas linhas de bronze cada harvest gravou
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.spot_stock_collect_log
  ADD COLUMN IF NOT EXISTS bronze_written integer;

COMMENT ON COLUMN public.spot_stock_collect_log.bronze_written IS
  'Linhas de supplier_products_raw gravadas via upsert_supplier_stock_raw nesta resposta (mesmo que o import falhe depois).';

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Import passa a fechar o bronze so do que tinha estoque e data o fechamento
-- ────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_stock        JSONB;
  v_processed    INTEGER := 0;
  v_updated      INTEGER := 0;
  v_created      INTEGER := 0;
  v_skipped      INTEGER := 0;
  v_errors       INTEGER := 0;
  v_bronze_closed INTEGER := 0;
  v_supplier_id  UUID;
  v_variant_id   UUID;
  v_sku          TEXT;
  v_error_skus   TEXT[] := '{}';
  v_skipped_skus TEXT[] := '{}';
BEGIN
  SELECT id INTO v_supplier_id
    FROM suppliers
   WHERE code = 'STRICKER' OR code = 'SPOT'
      OR name ILIKE '%spot%' OR name ILIKE '%stricker%'
   LIMIT 1;

  IF v_supplier_id IS NULL THEN
    RAISE EXCEPTION 'Fornecedor SPOT/Stricker não encontrado';
  END IF;

  FOR v_stock IN SELECT * FROM jsonb_array_elements(p_stocks) LOOP
    v_processed := v_processed + 1;
    v_sku := v_stock->>'Sku';

    BEGIN
      -- FIX B12: UPDATE com 6 janelas (antes tinha só 3)
      UPDATE variant_supplier_sources SET
        quantity       = COALESCE((v_stock->>'Quantity')::INTEGER, 0),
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
        last_synced_at = NOW(),
        sync_status    = 'synced',
        sync_error     = NULL,
        source         = 'spot_api',
        raw_data       = v_stock,
        updated_at     = NOW()
      WHERE supplier_sku = v_sku
        AND supplier_id  = v_supplier_id;

      IF FOUND THEN
        -- FIX B12: também propagar janelas 1-3 para product_variants
        UPDATE product_variants pv SET
          stock_quantity  = COALESCE((v_stock->>'Quantity')::INTEGER, 0),
          next_quantity_1 = NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0),
          next_date_1     = NULLIF(v_stock->>'NextDate1', '')::DATE,
          next_quantity_2 = NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0),
          next_date_2     = NULLIF(v_stock->>'NextDate2', '')::DATE,
          next_quantity_3 = NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0),
          next_date_3     = NULLIF(v_stock->>'NextDate3', '')::DATE,
          last_sync_at    = NOW()
        WHERE pv.supplier_sku = v_sku
          AND pv.is_active = true;

        v_updated := v_updated + 1;
      ELSE
        SELECT id INTO v_variant_id
          FROM product_variants
         WHERE sku = v_sku OR supplier_sku = v_sku
         LIMIT 1;

        IF v_variant_id IS NOT NULL THEN
          INSERT INTO variant_supplier_sources (
            organization_id, variant_id, supplier_id, supplier_sku,
            quantity, next_quantity_1, next_date_1, next_quantity_2, next_date_2,
            next_quantity_3, next_date_3, next_quantity_4, next_date_4,
            next_quantity_5, next_date_5, next_quantity_6, next_date_6,
            pack_quantity, min_qty_1, min_order_qty,
            is_active, is_preferred, priority,
            source, sync_status, last_synced_at, raw_data, sale_multiplier
          ) VALUES (
            '5db5aee1-064b-4ef4-9193-345dcd8274ea', v_variant_id, v_supplier_id, v_sku,
            COALESCE((v_stock->>'Quantity')::INTEGER, 0),
            NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0), NULLIF(v_stock->>'NextDate1', '')::DATE,
            NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0), NULLIF(v_stock->>'NextDate2', '')::DATE,
            NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0), NULLIF(v_stock->>'NextDate3', '')::DATE,
            NULLIF((v_stock->>'NextQuantity4')::INTEGER, 0), NULLIF(v_stock->>'NextDate4', '')::DATE,
            NULLIF((v_stock->>'NextQuantity5')::INTEGER, 0), NULLIF(v_stock->>'NextDate5', '')::DATE,
            NULLIF((v_stock->>'NextQuantity6')::INTEGER, 0), NULLIF(v_stock->>'NextDate6', '')::DATE,
            1, 1, 1, true, true, 1,
            'spot_api', 'synced', NOW(), v_stock, 1
          )
          ON CONFLICT (organization_id, variant_id, supplier_id) DO UPDATE SET
            quantity        = EXCLUDED.quantity,
            next_quantity_1 = EXCLUDED.next_quantity_1, next_date_1 = EXCLUDED.next_date_1,
            next_quantity_2 = EXCLUDED.next_quantity_2, next_date_2 = EXCLUDED.next_date_2,
            next_quantity_3 = EXCLUDED.next_quantity_3, next_date_3 = EXCLUDED.next_date_3,
            next_quantity_4 = EXCLUDED.next_quantity_4, next_date_4 = EXCLUDED.next_date_4,
            next_quantity_5 = EXCLUDED.next_quantity_5, next_date_5 = EXCLUDED.next_date_5,
            next_quantity_6 = EXCLUDED.next_quantity_6, next_date_6 = EXCLUDED.next_date_6,
            last_synced_at  = NOW(),
            sync_status     = 'synced',
            raw_data        = EXCLUDED.raw_data,
            updated_at      = NOW();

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

  -- Fechar ciclo de vida Bronze — só as linhas que realmente receberam este
  -- feed (stock_data presente). Linhas de SKU pai / stubs sem estoque ficam
  -- pendentes para não sumirem do radar de saúde do pipeline.
  WITH bruto AS (
    SELECT (e->>'Sku')::text AS sku, e AS dado
      FROM jsonb_array_elements(p_stocks) AS t(e)
  )
  UPDATE public.supplier_products_raw spr
     SET stock_status = 'processed'::supplier_raw_status,
         stock_processed_at = now()
    FROM bruto b
   WHERE spr.supplier_id = v_supplier_id
     AND spr.supplier_reference = b.sku
     AND spr.stock_data IS NOT NULL
     AND spr.stock_status IS DISTINCT FROM 'processed'::supplier_raw_status;
  GET DIAGNOSTICS v_bronze_closed = ROW_COUNT;

  RETURN QUERY SELECT
    v_processed, v_updated, v_created, v_skipped, v_errors,
    jsonb_build_object(
      'error_skus', to_jsonb(v_error_skus[1:10]),
      'skipped_skus_sample', to_jsonb(v_skipped_skus[1:10]),
      'supplier_id', v_supplier_id,
      'bronze_closed', v_bronze_closed,
      'fix_b12', '6_janelas_n8n_path_alinhado_com_pg_cron'
    );
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_import_stock_from_spot(jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_import_stock_from_spot(jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_import_stock_from_spot(jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO postgres;
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Harvest: bronze primeiro (caminho do n8n), import depois
-- ────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_spot_stock_collect_harvest()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, net, vault, pg_temp
AS $fn$
DECLARE
  rec          record;
  v_sc         int;
  v_body       text;
  v_token      text;
  v_payload    jsonb;
  v_stock      jsonb;
  v_items      int;
  v_req        bigint;
  v_bronze     int;
  v_import     jsonb;
  v_auth_ok    int := 0;
  v_auth_err   int := 0;
  v_stocks_ok  int := 0;
  v_stocks_err int := 0;
  v_wait       int := 0;
  v_sid        uuid;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_collect_harvest')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  -- O import resolve o fornecedor sem qualificar o schema (depende do search_path
  -- da chamada); aqui o search_path é 'pg_catalog, public, ...', então precisa
  -- repetir o FROM public.suppliers.
  SELECT s.id INTO v_sid
    FROM public.suppliers s
   WHERE s.code = 'STRICKER' OR s.code = 'SPOT'
      OR s.name ILIKE '%spot%' OR s.name ILIKE '%stricker%'
   LIMIT 1;

  -- ── Fase 1: respostas de autenticacao pendentes ──
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
      FROM public.spot_stock_collect_log l
     WHERE l.phase = 'auth' AND l.status = 'pending'
       AND l.started_at > now() - interval '60 minutes'
     ORDER BY l.id
     LIMIT 5
  LOOP
    SELECT status_code, content INTO v_sc, v_body
      FROM net._http_response WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_token := NULL;
    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        v_token := v_payload->>'Token';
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
      url := 'https://ws.spotgifts.com.br/api/v1SSL/stocks?token=' || v_token || '&lang=PT',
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
    SELECT status_code, content INTO v_sc, v_body
      FROM net._http_response WHERE id = rec.net_request_id;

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
             bytes_received = length(COALESCE(v_body, '')), items_count = v_items,
             error_message = 'payload de estoque invalido: HTTP ' || COALESCE(v_sc::text, '?')
                             || ' ' || left(COALESCE(v_body, ''), 200)
       WHERE id = rec.log_id;
      v_stocks_err := v_stocks_err + 1;
      CONTINUE;
    END IF;

    -- (A) Grava o ESTOQUE no bronze pelo caminho oficial (mesmo da RPC do n8n).
    --     Sem isso o fn_spot_stock_fast_sync nunca vê estoque novo.
    v_bronze := 0;
    IF v_sid IS NOT NULL THEN
      FOR v_stock IN SELECT e FROM jsonb_array_elements(v_payload->'Stocks') AS t(e) LOOP
        BEGIN
          PERFORM public.upsert_supplier_stock_raw(
            v_sid, v_stock->>'Sku', v_stock, NULL::uuid);
          v_bronze := v_bronze + 1;
        EXCEPTION WHEN OTHERS THEN
          NULL;  -- SKU pai / referencia invalida nao derruba a coleta inteira
        END;
      END LOOP;
    END IF;

    -- (B) Import real: bronze -> VSS -> product_variants
    --     PERFORM porque a funcao devolve TABLE (atribuir a jsonb quebrava).
    BEGIN
      PERFORM public.fn_import_stock_from_spot(v_payload->'Stocks');
      v_import := jsonb_build_object('ok', true, 'bronze_written', v_bronze);
    EXCEPTION WHEN OTHERS THEN
      v_import := jsonb_build_object('ok', false, 'bronze_written', v_bronze,
                                     'error', SQLERRM);
    END;

    UPDATE public.spot_stock_collect_log
       SET status = 'ok', finished_at = now(), http_status = v_sc,
           bytes_received = length(v_body), items_count = v_items,
           bronze_written = v_bronze,
           import_result  = v_import,
           error_message  = CASE WHEN (v_import->>'ok') = 'true' THEN NULL
                                 ELSE 'import: ' || left(COALESCE(v_import->>'error', '?'), 200) END
     WHERE id = rec.log_id;
    v_stocks_ok := v_stocks_ok + 1;

    -- Fecha a cadeia: apos importar, propaga bronze -> gold sem esperar o cron.
    BEGIN
      PERFORM public.fn_spot_stock_fast_sync();
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.spot_stock_collect_log (phase, status, finished_at, error_message)
      VALUES ('import', 'error', now(), 'fn_spot_stock_fast_sync: ' || SQLERRM);
    END;
  END LOOP;

  -- Respostas antigas de servidor ficam marcadas para nao travar a fila
  UPDATE public.spot_stock_collect_log
     SET status = 'error', finished_at = now(),
         error_message = COALESCE(error_message, 'sem resposta do pg_net (timeout)')
   WHERE status = 'pending'
     AND started_at < now() - interval '60 minutes';

  RETURN jsonb_build_object(
    'auth_ok',    v_auth_ok,
    'auth_err',   v_auth_err,
    'stocks_ok',  v_stocks_ok,
    'stocks_err', v_stocks_err,
    'waiting',    v_wait,
    'at',         now()
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_spot_stock_collect_harvest() TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_spot_stock_collect_harvest() TO postgres;
END $$;