-- Item estoque-fornecedores-frete linha 9 do anexo A: preco de personalizacao
-- da Spot sem sincronizacao agendada entre bronze e gold.
--
-- Medido em producao em 13/12/2026:
--   supplier_customization_raw    327 linhas, todas pending, processed_at NULL
--   product_customization_prices  28449 linhas, max(updated_at) = 2026-06-13
--   supplier_products_raw         3979 linhas do fornecedor, updated hoje
--   cron.job                      nenhum job cita promotion/customization
--
-- `fn_promote_customization_to_gold` existe e e idempotente (ON CONFLICT DO
-- UPDATE em product_customization_prices), mas NENHUM agendamento a executa.
-- O feed de produtos chega fresco e o preco de gravacao fica congelado em
-- junho: o cotador usa preco de personalizacao de seis meses atras.
--
-- Execucao medida (transacao com ROLLBACK, 13/12/2026): 5,8s,
-- products_processed 1219, records_inserted_or_updated 33159, skipped 0
-- -> 4607 precos por produto faltando na gold.
--
-- O coletor do bronze (PR #5258) reabre as linhas para 'pending' quando o
-- conteudo muda; sem consumidor de pending o status nunca avanca e o card de
-- admin mostra "pending: 327" para sempre. Esta migration fecha a segunda
-- metade do pipeline: promove e marca o lote como processado.

CREATE OR REPLACE FUNCTION public.fn_spot_customization_promote_tick(
  p_supplier_id uuid DEFAULT 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_res    jsonb;
  v_marked int := 0;
BEGIN
  BEGIN
    v_res := public.fn_promote_customization_to_gold(p_supplier_id);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.spot_stock_collect_log (phase, status, finished_at, error_message)
    VALUES ('cust_promote', 'error', now(), SQLERRM);
    RAISE;
  END;

  -- processed_at/updated_at intocados de proposito: `updated_at` e a idade do
  -- ULTIMO LOTE recebido e alimenta o alerta de bronze parado
  -- (fn_admin_spot_customization_status -> raw_age_days -> isSpotCustomizationStale).
  UPDATE public.supplier_customization_raw
     SET status = 'processed', processed_at = now()
   WHERE supplier_id = p_supplier_id AND status = 'pending';
  GET DIAGNOSTICS v_marked = ROW_COUNT;

  INSERT INTO public.spot_stock_collect_log (phase, status, finished_at, items_count, import_result)
  VALUES ('cust_promote', 'ok', now(),
          COALESCE((v_res->>'records_inserted_or_updated')::int, 0), v_res);

  RETURN jsonb_build_object('promote', v_res, 'raw_marked_processed', v_marked, 'at', now());
END;
$function$;

COMMENT ON FUNCTION public.fn_spot_customization_promote_tick(uuid) IS
  'Promove supplier_customization_raw -> product_customization_prices e marca o lote como processed. Idempotente; chamada pelo cron spot-cust-promote-daily.';

DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname = 'spot-cust-promote-daily';
  PERFORM cron.schedule(
    'spot-cust-promote-daily',
    '0 6 * * *',
    $cmd$SELECT public.fn_cron_safe_run(4402::bigint, $q$SELECT public.fn_spot_customization_promote_tick();$q$, 180000, 'spot-cust-promote');$cmd$
  );
END $sched$;
