-- Migration: 20261201060001_fix_spot_stock_fast_sync_stale_guard
-- O sync horário de estoque SPOT (cron 265 spot-stock-fast-sync ->
-- fn_spot_stock_fast_sync) para de "parecer fresco" quando o feed SPOT
-- está parado: se o bronze não recebe escrita real de estoque há mais de
-- 6h, a função levanta exceção, não regrava last_synced_at/last_sync_at e
-- o job aparece como falha em cron.job_run_details.
--
-- Causa: fn_spot_stock_fast_sync só copia supplier_products_raw.stock_data
-- (bronze) para variant_supplier_sources (VSS) e product_variants (Gold) e
-- carimba last_synced_at=now() a cada hora, sem olhar a idade do bronze.
-- O feed real (n8n "SPOT - ATUALIZAÇÃO ESTOQUE" xOzV2EOv3uJUgKyJ e
-- "SPOT - GESTÃO DE PRODUTOS" AF0p45RVqCQZvGTC) está inativo desde junho:
-- o vendedor vê estoque de ~5 meses atrás marcado como sincronizado agora. P0 #44 da auditoria
-- docs/auditoria-planejado-nao-implementado-2026-11-28.
--
-- Verificado ao vivo (2026-12-01 05:52 UTC, doufsxqlfjyuvxuezpln):
--   max(stock_synced_at) do bronze SPOT = 2026-06-23 07:01 UTC
--   (3665 linhas com stock_data?'Quantity', nenhuma com stock_synced_at NULL);
--   max(stock_data->>'_updated_at') (carimbo de fn_upsert_stocks_bulk_spot,
--   chamado pelo n8n xOzV2EOv3uJUgKyJ, inativo) = 2026-06-08 16:42 UTC;
--   max(variant_supplier_sources.last_synced_at) SPOT = 2026-12-01 05:40 UTC;
--   cron 265 '40 * * * *' via fn_cron_safe_run(109, ...) = succeeded a cada hora.
--   Única chamada da função: o cron 265 (nenhuma outra função, edge ou front).
--   Grants atuais (postgres, service_role) e owner postgres são preservados
--   pelo CREATE OR REPLACE.
--
-- Fix: mesma função e mesmos 3 passos; só acrescenta o guard logo após o
-- advisory lock e inclui pg_temp no search_path (SECURITY DEFINER).
-- Limite de 6h (feed original: a cada 15-30 min). Quando o feed voltar a
-- gravar no bronze, o carimbo da escrita libera o guard sozinho.
--
-- Rollback: supabase/rollbacks/20261201060001_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT prosrc LIKE '%GUARD bronze velho%' FROM pg_proc WHERE proname = 'fn_spot_stock_fast_sync';  -- true
--   SELECT proconfig FROM pg_proc WHERE proname = 'fn_spot_stock_fast_sync';  -- {"search_path=public, pg_temp"}
--   -- enquanto o feed SPOT estiver parado, a próxima execução do cron 265 (minuto 40) fica:
--   SELECT status, return_message FROM cron.job_run_details WHERE jobid = 265 ORDER BY start_time DESC LIMIT 1;  -- failed, "... bronze desatualizado ..."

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
