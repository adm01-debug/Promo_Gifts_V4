CREATE OR REPLACE FUNCTION public.fn_spot_stock_fast_sync()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_sid        CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_prata      int := 0;
  v_vss        int := 0;
  v_pv         int := 0;
  v_swatches   int := 0;
  v_fixed      int := 0;
  v_closed     int := 0;
  v_sem_vinculo int := 0;
  v_pids       uuid[];
  v_bronze_at  timestamptz;
  v_prev_bulk  text := current_setting('app.bulk_import_mode', true);
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_fast_sync')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'synced_at', now());
  END IF;

  -- GUARD bronze velho: sem escrita de estoque SPOT no bronze nas ultimas 6h, nada e regravado e o job
  -- falha (fn_cron_safe_run/pg_cron registram). Carimbos: stock_synced_at (fn_spot_ingest_stocks_to_bronze,
  -- upsert_supplier_stock_raw) e stock_data->>'_updated_at' (fn_upsert_stocks_bulk_spot, n8n).
  -- ANTI-REGRESSAO: NAO REMOVER.
  SELECT GREATEST(
           max(stock_synced_at),
           max(CASE WHEN stock_data ->> '_updated_at' ~ '^\d{4}-\d{2}-\d{2}'
                    THEN (stock_data ->> '_updated_at')::timestamptz END))
    INTO v_bronze_at
    FROM public.supplier_products_raw
   WHERE supplier_id = v_sid AND stock_data IS NOT NULL AND stock_data ? 'Quantity';
  IF v_bronze_at IS NULL OR v_bronze_at < now() - interval '6 hours' THEN
    RAISE EXCEPTION 'fn_spot_stock_fast_sync: estoque SPOT no bronze desatualizado (ultima escrita: %, limite 6h) — feed SPOT parado; nada foi regravado', COALESCE(v_bronze_at::text, 'nunca')
      USING ERRCODE = 'P0001',
            HINT = 'Conferir a coleta horaria spot-stock-collect-harvest (spot_stock_collect_log) e o feed da SPOT.';
  END IF;

  -- Origem de escrita automatica (nao cria trava falsa em products.locked_fields) e modo lote
  -- (fn_trigger_rebuild_swatches_on_variant sai sem fazer nada; o rebuild e explicito no PASSO 4).
  PERFORM set_config('app.write_source', 'pipeline_stock', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- PASSO 1: Bronze -> Prata. Valores brutos (inclui datas passadas: ficam preservadas na Prata).
  -- Quantity ilegivel: a linha e pulada (nao zera estoque por engano). Data malformada vira NULL.
  WITH s AS (
    SELECT spr.id AS raw_id,
      GREATEST(public.fn_safe_int(spr.stock_data ->> 'Quantity'), 0) AS qty,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity1') AS nq1, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate1') AS nd1,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity2') AS nq2, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate2') AS nd2,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity3') AS nq3, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate3') AS nd3,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity4') AS nq4, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate4') AS nd4,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity5') AS nq5, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate5') AS nd5,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity6') AS nq6, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate6') AS nd6
    FROM public.supplier_products_raw spr
    WHERE spr.supplier_id = v_sid
      AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity'
      AND public.fn_safe_int(spr.stock_data ->> 'Quantity') IS NOT NULL
  )
  UPDATE public.produtos_padronizacao_variantes ppv
     SET stock_quantity = s.qty,
           next_quantity_1 = s.nq1, next_date_1 = s.nd1,
           next_quantity_2 = s.nq2, next_date_2 = s.nd2,
           next_quantity_3 = s.nq3, next_date_3 = s.nd3,
           next_quantity_4 = s.nq4, next_date_4 = s.nd4,
           next_quantity_5 = s.nq5, next_date_5 = s.nd5,
           next_quantity_6 = s.nq6, next_date_6 = s.nd6,
         stock_synced_at = now(),
         updated_at = now()
    FROM s
   WHERE ppv.supplier_id = v_sid AND ppv.raw_id = s.raw_id
     AND (ppv.stock_quantity IS DISTINCT FROM s.qty
        OR ppv.next_quantity_1 IS DISTINCT FROM s.nq1 OR ppv.next_date_1 IS DISTINCT FROM s.nd1
        OR ppv.next_quantity_2 IS DISTINCT FROM s.nq2 OR ppv.next_date_2 IS DISTINCT FROM s.nd2
        OR ppv.next_quantity_3 IS DISTINCT FROM s.nq3 OR ppv.next_date_3 IS DISTINCT FROM s.nd3
        OR ppv.next_quantity_4 IS DISTINCT FROM s.nq4 OR ppv.next_date_4 IS DISTINCT FROM s.nd4
        OR ppv.next_quantity_5 IS DISTINCT FROM s.nq5 OR ppv.next_date_5 IS DISTINCT FROM s.nd5
        OR ppv.next_quantity_6 IS DISTINCT FROM s.nq6 OR ppv.next_date_6 IS DISTINCT FROM s.nd6);
  GET DIAGNOSTICS v_prata = ROW_COUNT;

  SELECT count(*) INTO v_sem_vinculo
    FROM public.produtos_padronizacao_variantes ppv
    JOIN public.supplier_products_raw spr ON spr.id = ppv.raw_id
   WHERE ppv.supplier_id = v_sid AND ppv.variant_id IS NULL
     AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity';

  -- PASSO 2: Prata -> Ouro (variant_supplier_sources). Janelas ja vencidas viram NULL (mesmo criterio de
  -- trg_zz_sanitize_restock_dates), por isso a comparacao e feita contra o valor ja saneado: sem regravar a cada hora.
  WITH e AS (
    SELECT DISTINCT ON (ppv.variant_id)
      ppv.variant_id, ppv.stock_quantity AS qty,
      CASE WHEN ppv.next_date_1 >= CURRENT_DATE THEN ppv.next_quantity_1 END AS q1,
      CASE WHEN ppv.next_date_1 >= CURRENT_DATE THEN ppv.next_date_1 END AS d1,
      CASE WHEN ppv.next_date_2 >= CURRENT_DATE THEN ppv.next_quantity_2 END AS q2,
      CASE WHEN ppv.next_date_2 >= CURRENT_DATE THEN ppv.next_date_2 END AS d2,
      CASE WHEN ppv.next_date_3 >= CURRENT_DATE THEN ppv.next_quantity_3 END AS q3,
      CASE WHEN ppv.next_date_3 >= CURRENT_DATE THEN ppv.next_date_3 END AS d3,
      CASE WHEN ppv.next_date_4 >= CURRENT_DATE THEN ppv.next_quantity_4 END AS q4,
      CASE WHEN ppv.next_date_4 >= CURRENT_DATE THEN ppv.next_date_4 END AS d4,
      CASE WHEN ppv.next_date_5 >= CURRENT_DATE THEN ppv.next_quantity_5 END AS q5,
      CASE WHEN ppv.next_date_5 >= CURRENT_DATE THEN ppv.next_date_5 END AS d5,
      CASE WHEN ppv.next_date_6 >= CURRENT_DATE THEN ppv.next_quantity_6 END AS q6,
      CASE WHEN ppv.next_date_6 >= CURRENT_DATE THEN ppv.next_date_6 END AS d6
    FROM public.produtos_padronizacao_variantes ppv
    JOIN public.supplier_products_raw spr ON spr.id = ppv.raw_id
    WHERE ppv.supplier_id = v_sid AND ppv.variant_id IS NOT NULL AND ppv.stock_quantity IS NOT NULL
      AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity'
    ORDER BY ppv.variant_id, ppv.updated_at DESC
  )
  UPDATE public.variant_supplier_sources vss
     SET quantity = e.qty, stock_main_warehouse = e.qty,
           next_quantity_1 = e.q1, next_date_1 = e.d1,
           next_quantity_2 = e.q2, next_date_2 = e.d2,
           next_quantity_3 = e.q3, next_date_3 = e.d3,
           next_quantity_4 = e.q4, next_date_4 = e.d4,
           next_quantity_5 = e.q5, next_date_5 = e.d5,
           next_quantity_6 = e.q6, next_date_6 = e.d6,
         source = 'silver_spot', last_synced_at = now(), stock_synced_at = now(), updated_at = now()
    FROM e
   WHERE vss.variant_id = e.variant_id AND vss.supplier_id = v_sid
     AND (vss.quantity IS DISTINCT FROM e.qty OR vss.stock_main_warehouse IS DISTINCT FROM e.qty
        OR vss.next_quantity_1 IS DISTINCT FROM e.q1 OR vss.next_date_1 IS DISTINCT FROM e.d1
        OR vss.next_quantity_2 IS DISTINCT FROM e.q2 OR vss.next_date_2 IS DISTINCT FROM e.d2
        OR vss.next_quantity_3 IS DISTINCT FROM e.q3 OR vss.next_date_3 IS DISTINCT FROM e.d3
        OR vss.next_quantity_4 IS DISTINCT FROM e.q4 OR vss.next_date_4 IS DISTINCT FROM e.d4
        OR vss.next_quantity_5 IS DISTINCT FROM e.q5 OR vss.next_date_5 IS DISTINCT FROM e.d5
        OR vss.next_quantity_6 IS DISTINCT FROM e.q6 OR vss.next_date_6 IS DISTINCT FROM e.d6);
  GET DIAGNOSTICS v_vss = ROW_COUNT;

  -- PASSO 3: Prata -> Ouro (product_variants). Para o vendedor so entram datas futuras (> hoje).
  -- So grava o que mudou: variante inalterada nao dispara trg_sync_variant_to_product.
  WITH e AS (
    SELECT DISTINCT ON (ppv.variant_id)
      ppv.variant_id, ppv.stock_quantity AS qty,
      CASE WHEN ppv.next_date_1 > CURRENT_DATE THEN ppv.next_quantity_1 END AS q1,
      CASE WHEN ppv.next_date_1 > CURRENT_DATE THEN ppv.next_date_1 END AS d1,
      CASE WHEN ppv.next_date_2 > CURRENT_DATE THEN ppv.next_quantity_2 END AS q2,
      CASE WHEN ppv.next_date_2 > CURRENT_DATE THEN ppv.next_date_2 END AS d2,
      CASE WHEN ppv.next_date_3 > CURRENT_DATE THEN ppv.next_quantity_3 END AS q3,
      CASE WHEN ppv.next_date_3 > CURRENT_DATE THEN ppv.next_date_3 END AS d3,
      CASE WHEN ppv.next_date_4 > CURRENT_DATE THEN ppv.next_quantity_4 END AS q4,
      CASE WHEN ppv.next_date_4 > CURRENT_DATE THEN ppv.next_date_4 END AS d4,
      CASE WHEN ppv.next_date_5 > CURRENT_DATE THEN ppv.next_quantity_5 END AS q5,
      CASE WHEN ppv.next_date_5 > CURRENT_DATE THEN ppv.next_date_5 END AS d5,
      CASE WHEN ppv.next_date_6 > CURRENT_DATE THEN ppv.next_quantity_6 END AS q6,
      CASE WHEN ppv.next_date_6 > CURRENT_DATE THEN ppv.next_date_6 END AS d6
    FROM public.produtos_padronizacao_variantes ppv
    JOIN public.supplier_products_raw spr ON spr.id = ppv.raw_id
    WHERE ppv.supplier_id = v_sid AND ppv.variant_id IS NOT NULL AND ppv.stock_quantity IS NOT NULL
      AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity'
    ORDER BY ppv.variant_id, ppv.updated_at DESC
  ), upd AS (
    UPDATE public.product_variants pv
       SET stock_quantity = e.qty,
           next_quantity_1 = e.q1, next_date_1 = e.d1,
           next_quantity_2 = e.q2, next_date_2 = e.d2,
           next_quantity_3 = e.q3, next_date_3 = e.d3,
           next_quantity_4 = e.q4, next_date_4 = e.d4,
           next_quantity_5 = e.q5, next_date_5 = e.d5,
           next_quantity_6 = e.q6, next_date_6 = e.d6,
           last_sync_at = now()
      FROM e
     WHERE pv.id = e.variant_id AND pv.is_active = true
       AND (pv.stock_quantity IS DISTINCT FROM e.qty
          OR pv.next_quantity_1 IS DISTINCT FROM e.q1 OR pv.next_date_1 IS DISTINCT FROM e.d1
        OR pv.next_quantity_2 IS DISTINCT FROM e.q2 OR pv.next_date_2 IS DISTINCT FROM e.d2
        OR pv.next_quantity_3 IS DISTINCT FROM e.q3 OR pv.next_date_3 IS DISTINCT FROM e.d3
        OR pv.next_quantity_4 IS DISTINCT FROM e.q4 OR pv.next_date_4 IS DISTINCT FROM e.d4
        OR pv.next_quantity_5 IS DISTINCT FROM e.q5 OR pv.next_date_5 IS DISTINCT FROM e.d5
        OR pv.next_quantity_6 IS DISTINCT FROM e.q6 OR pv.next_date_6 IS DISTINCT FROM e.d6)
    RETURNING pv.product_id
  )
  SELECT count(*), array_agg(DISTINCT product_id) FILTER (WHERE product_id IS NOT NULL)
    INTO v_pv, v_pids
    FROM upd;

  -- PASSO 4a: color_swatches. Com app.bulk_import_mode o gatilho por variante nao roda; fn_rebuild_color_swatches
  -- RETORNA jsonb (PERFORM nao grava nada), entao o UPDATE explicito vale so para os produtos alterados no PASSO 3.
  IF v_pids IS NOT NULL THEN
    UPDATE public.products p
       SET color_swatches = s.sw
      FROM (SELECT x.id, public.fn_rebuild_color_swatches(x.id) AS sw FROM unnest(v_pids) AS x(id)) s
     WHERE p.id = s.id AND p.color_swatches IS DISTINCT FROM s.sw;
    GET DIAGNOSTICS v_swatches = ROW_COUNT;
  END IF;

  -- PASSO 4b: is_stockout dos produtos SPOT ativos (so corrige divergencia; nao desativa nem esconde produto).
  UPDATE public.products p
     SET is_stockout = (p.stock_quantity <= 0), updated_at = now()
   WHERE p.supplier_id = v_sid AND p.is_active = true
     AND p.is_stockout IS DISTINCT FROM (p.stock_quantity <= 0);
  GET DIAGNOSTICS v_fixed = ROW_COUNT;

  -- PASSO 4c: fecha o ciclo do Bronze (so o que estava pendente e tem estoque lido).
  UPDATE public.supplier_products_raw
     SET stock_status = 'processed'::public.supplier_raw_status, stock_processed_at = now()
   WHERE supplier_id = v_sid AND stock_data IS NOT NULL AND stock_data ? 'Quantity'
     AND stock_status IS DISTINCT FROM 'processed'::public.supplier_raw_status;
  GET DIAGNOSTICS v_closed = ROW_COUNT;

  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);

  RETURN jsonb_build_object(
    'prata_updated', v_prata,
    'vss_updated', v_vss,
    'variants_updated', v_pv,
    'swatches_rebuilt', v_swatches,
    'stockout_corrected', v_fixed,
    'bronze_closed', v_closed,
    'prata_sem_variant_id', v_sem_vinculo,
    'source', 'bronze_spot_via_prata',
    'guard_pv', 'datas_passadas_NAO_propagadas_ao_ouro',
    'synced_at', now()
  );
END;
$function$
