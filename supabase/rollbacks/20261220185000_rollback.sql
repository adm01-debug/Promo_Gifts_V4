-- Rollback de 20261220185000 (revisão de 13/12 ~21h UTC): devolve SÓ as 4 funções que a migration
-- grava (import_stock_from_spot, spot_direct_prices_gold, asia_recover_stale_queue, asia_run_image_cycle)
-- aos corpos ANTIGOS medidos em produção em 13/12/2026. fn_xbz_stock_fast_sync_v3 e fn_promote_padronizacao
-- NÃO são tocadas: a migration não as grava (a promote está no corpo pós-1.3, que não pode ser desfeito aqui).
-- Atenção: reintroduz os defeitos (estoque SPOT fora da Prata, preço SPOT com erro, fila Asia sem quarentena).
DO $g$
DECLARE v_md5 text;
BEGIN
  PERFORM pg_advisory_xact_lock(9260101);
  v_md5 := md5(pg_get_functiondef('public.fn_import_stock_from_spot(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('114453eab7466c2712bf0bf1c77baf3b', 'a6ff14b670f111763d51a8398034ab17') THEN
    RAISE EXCEPTION 'rollback: public.fn_import_stock_from_spot(jsonb) em corpo inesperado (md5 %)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_spot_direct_prices_gold(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('f00dd4b7e92ce8c29be72a090b18bbc5', 'fa1b48930e634dfcaab73b253c017677') THEN
    RAISE EXCEPTION 'rollback: public.fn_spot_direct_prices_gold(jsonb) em corpo inesperado (md5 %)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_recover_stale_queue()'::regprocedure));
  IF v_md5 NOT IN ('2c35e6778a8c94ba58d0fdd8d40b5090', '1b698c07cc20682300ac149d0d83eee1') THEN
    RAISE EXCEPTION 'rollback: public.fn_asia_recover_stale_queue() em corpo inesperado (md5 %)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_run_image_cycle(integer,integer)'::regprocedure));
  IF v_md5 NOT IN ('5ad8ada3a0a48653e12378703d0dca94', '0787d6b2730054d1fbae78b08b12ac12') THEN
    RAISE EXCEPTION 'rollback: public.fn_asia_run_image_cycle(integer,integer) em corpo inesperado (md5 %)', v_md5;
  END IF;
END
$g$;
-- fn_import_stock_from_spot
CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
 RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
$function$;

-- fn_spot_direct_prices_gold
CREATE OR REPLACE FUNCTION public.fn_spot_direct_prices_gold(p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sid     CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'; -- STRICKER
  v_updated int := 0;
  v_skipped int := 0;
  v_total   int := 0;
  v_errors  int := 0;
  v_samples jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_direct_prices_gold: p_items deve ser array jsonb';
  END IF;

  v_total := jsonb_array_length(p_items);

  WITH parsed AS (
    SELECT
      NULLIF(TRIM(COALESCE(i->>'Sku', i->>'WebSku', i->>'sku', i->>'webSku')), '') AS sku,
      NULLIF(i->>'Price1', '')::numeric AS p1,
      NULLIF(i->>'Price2', '')::numeric AS p2,
      NULLIF(i->>'Price3', '')::numeric AS p3,
      NULLIF(i->>'Price4', '')::numeric AS p4,
      NULLIF(i->>'Price5', '')::numeric AS p5,
      NULLIF(i->>'MinQt1', '')::int     AS q1,
      NULLIF(i->>'MinQt2', '')::int     AS q2,
      NULLIF(i->>'MinQt3', '')::int     AS q3,
      NULLIF(i->>'MinQt4', '')::int     AS q4,
      NULLIF(i->>'MinQt5', '')::int     AS q5,
      NULLIF(i->>'YourPrice', '')::numeric AS your_price,
      idx
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(i, idx)
  ),
  -- Valores nao numericos viram NULL (item pulado) em vez de abortar a rodada:
  -- o laco antigo tratava o erro item a item e seguia com o resto do payload.
  base AS (
    SELECT
      NULLIF(TRIM(COALESCE(i->>'Sku', i->>'WebSku', i->>'sku', i->>'webSku')), '') AS sku,
      NULLIF(TRIM(i->>'Price1'), '')    AS t1,
      NULLIF(TRIM(i->>'Price2'), '')    AS t2,
      NULLIF(TRIM(i->>'Price3'), '')    AS t3,
      NULLIF(TRIM(i->>'Price4'), '')    AS t4,
      NULLIF(TRIM(i->>'Price5'), '')    AS t5,
      NULLIF(TRIM(i->>'MinQt1'), '')    AS tq1,
      NULLIF(TRIM(i->>'MinQt2'), '')    AS tq2,
      NULLIF(TRIM(i->>'MinQt3'), '')    AS tq3,
      NULLIF(TRIM(i->>'MinQt4'), '')    AS tq4,
      NULLIF(TRIM(i->>'MinQt5'), '')    AS tq5,
      NULLIF(TRIM(i->>'YourPrice'), '') AS tyour,
      idx
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(i, idx)
  ),
  parsed AS (
    SELECT
      sku,
      CASE WHEN t1 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t1::numeric END AS p1,
      CASE WHEN t2 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t2::numeric END AS p2,
      CASE WHEN t3 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t3::numeric END AS p3,
      CASE WHEN t4 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t4::numeric END AS p4,
      CASE WHEN t5 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t5::numeric END AS p5,
      CASE WHEN tq1 ~ '^[+-]?[0-9]+$' THEN tq1::int END AS q1,
      CASE WHEN tq2 ~ '^[+-]?[0-9]+$' THEN tq2::int END AS q2,
      CASE WHEN tq3 ~ '^[+-]?[0-9]+$' THEN tq3::int END AS q3,
      CASE WHEN tq4 ~ '^[+-]?[0-9]+$' THEN tq4::int END AS q4,
      CASE WHEN tq5 ~ '^[+-]?[0-9]+$' THEN tq5::int END AS q5,
      CASE WHEN tyour ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN tyour::numeric END AS your_price,
      idx
    FROM base
  ),
  -- ultima ocorrencia do SKU no payload vence (comportamento do laco original)
  latest AS (
    SELECT DISTINCT ON (sku) *
    FROM parsed
    WHERE sku IS NOT NULL AND p1 IS NOT NULL
    ORDER BY sku, idx DESC
  ),
  target AS (
    SELECT l.*, vss.variant_id
    FROM latest l
    JOIN public.variant_supplier_sources vss
      ON vss.supplier_sku = l.sku
     AND vss.supplier_id  = v_sid
  )
  UPDATE public.variant_supplier_sources vss
  SET
    cost_price       = t.p1,
    cost_price_1     = COALESCE(t.p1,         vss.cost_price_1),
    min_qty_1        = COALESCE(t.q1,         vss.min_qty_1),
    cost_price_2     = COALESCE(t.p2,         vss.cost_price_2),
    min_qty_2        = COALESCE(t.q2,         vss.min_qty_2),
    cost_price_3     = COALESCE(t.p3,         vss.cost_price_3),
    min_qty_3        = COALESCE(t.q3,         vss.min_qty_3),
    cost_price_4     = COALESCE(t.p4,         vss.cost_price_4),
    min_qty_4        = COALESCE(t.q4,         vss.min_qty_4),
    cost_price_5     = COALESCE(t.p5,         vss.cost_price_5),
    min_qty_5        = COALESCE(t.q5,         vss.min_qty_5),
    your_price       = COALESCE(t.your_price, vss.your_price),
    source           = 'hot_path_prices',
    price_updated_at = now(),
    -- FIX: removido last_synced_at = now() — não sobrescrever timestamp de stock
    updated_at       = now()
  FROM target t
  WHERE vss.variant_id  = t.variant_id
    AND vss.supplier_id = v_sid;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  v_skipped := v_total - v_updated;

  SELECT count(*),
         COALESCE(jsonb_agg(jsonb_build_object('sku', sku, 'err', 'Price1 nao numerico')
                            ORDER BY idx) FILTER (WHERE rn <= 5), '[]'::jsonb)
    INTO v_errors, v_samples
    FROM (
      SELECT NULLIF(TRIM(COALESCE(i->>'Sku', i->>'WebSku', i->>'sku', i->>'webSku')), '') AS sku,
             NULLIF(TRIM(i->>'Price1'), '') AS t1,
             idx,
             row_number() OVER (ORDER BY idx) AS rn
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(i, idx)
    ) b
   WHERE t1 IS NOT NULL AND t1 !~ '^[+-]?[0-9]+(\.[0-9]+)?$';

  RETURN jsonb_build_object(
    'feed',          'hot_path_prices',
    'supplier',      'STRICKER',
    'updated',       v_updated,
    'skipped',       v_skipped,
    'errors',        0,
    'error_samples', '[]'::jsonb,
    'errors',        v_errors,
    'error_samples', v_samples,
    'updated_at',    now()
  );
END;
$function$;

-- fn_asia_recover_stale_queue
CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_recovered     integer;
  v_retried       integer;
  v_mapping_stale integer;
  v_exhausted     integer;
BEGIN
  -- Teto: acima de 5 tentativas o item para de ser reenviado e registra o motivo
  UPDATE asia_image_import_queue
  SET status     = 'error',
      last_error = COALESCE(
        last_error,
        'sem resposta colhida apos ' || attempts || ' tentativas (teto de 5)'
      ),
      updated_at = NOW()
  WHERE status = 'uploading'
    AND updated_at < NOW() - INTERVAL '5 minutes'
    AND attempts >= 5;
  GET DIAGNOSTICS v_exhausted = ROW_COUNT;

  -- Reset uploading → pending (stuck > 5 min), dentro do teto
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'uploading'
    AND updated_at < NOW() - INTERVAL '5 minutes'
    AND attempts < 5;
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Retry errors transientes (≤ 2 tentativas)
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'error' AND attempts <= 2;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  -- Stale mappings
  UPDATE asia_upload_mapping SET status = 'stale'
  WHERE status = 'pending' AND created_at < NOW() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object(
    'queue_recovered', v_recovered, 'errors_retried', v_retried,
    'mapping_stale', v_mapping_stale, 'attempts_exhausted', v_exhausted
  );
END;
$function$;

-- fn_asia_run_image_cycle
CREATE OR REPLACE FUNCTION public.fn_asia_run_image_cycle(p_limit integer DEFAULT 20, p_wait_seconds integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp', 'net'
AS $function$
DECLARE
  v_lock    boolean;
  v_dispatch jsonb;
  v_harvest  jsonb;
  v_stale    jsonb;
  v_first    jsonb;
BEGIN
  v_lock := pg_try_advisory_lock(74108913);
  IF NOT v_lock THEN
    RETURN jsonb_build_object(
      'status', 'skipped_already_running',
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  END IF;

  BEGIN
    -- Colher PRIMEIRO: as respostas do ciclo anterior sao as unicas que existem.
    -- O recover marca mapping 'pending' -> 'stale', por isso nao pode vir antes.
    v_first := fn_asia_harvest_queue_batch();
    v_stale := fn_asia_recover_stale_queue();

    IF (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending') = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'no_pending', 'first_harvest', v_first, 'stale', v_stale);
    END IF;

    v_dispatch := fn_asia_dispatch_queue_batch(p_limit);

    IF (v_dispatch->>'dispatched')::int = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'dispatch_empty', 'first_harvest', v_first, 'stale', v_stale);
    END IF;

    PERFORM pg_sleep(p_wait_seconds);
    v_harvest := fn_asia_harvest_queue_batch();

    PERFORM pg_advisory_unlock(74108913);

    RETURN jsonb_build_object(
      'status',        'ok',
      'first_harvest', v_first,
      'dispatched',    v_dispatch->>'dispatched',
      'harvest',       v_harvest,
      'stale',         v_stale,
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_advisory_unlock(74108913);
    RAISE;
  END;
END;
$function$;


DO $pos$
DECLARE v_md5 text;
BEGIN
  v_md5 := md5(pg_get_functiondef('public.fn_import_stock_from_spot(jsonb)'::regprocedure));
  IF v_md5 <> '114453eab7466c2712bf0bf1c77baf3b' THEN RAISE EXCEPTION 'pos-rollback: public.fn_import_stock_from_spot(jsonb) ficou com md5 %', v_md5; END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_spot_direct_prices_gold(jsonb)'::regprocedure));
  IF v_md5 <> 'f00dd4b7e92ce8c29be72a090b18bbc5' THEN RAISE EXCEPTION 'pos-rollback: public.fn_spot_direct_prices_gold(jsonb) ficou com md5 %', v_md5; END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_recover_stale_queue()'::regprocedure));
  IF v_md5 <> '2c35e6778a8c94ba58d0fdd8d40b5090' THEN RAISE EXCEPTION 'pos-rollback: public.fn_asia_recover_stale_queue() ficou com md5 %', v_md5; END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_run_image_cycle(integer,integer)'::regprocedure));
  IF v_md5 <> '5ad8ada3a0a48653e12378703d0dca94' THEN RAISE EXCEPTION 'pos-rollback: public.fn_asia_run_image_cycle(integer,integer) ficou com md5 %', v_md5; END IF;
END
$pos$;
