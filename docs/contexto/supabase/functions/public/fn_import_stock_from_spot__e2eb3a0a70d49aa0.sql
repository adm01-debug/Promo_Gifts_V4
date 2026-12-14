CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
 RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_ing  jsonb;
  v_sync jsonb;
BEGIN
  v_ing  := public.fn_spot_ingest_stocks_to_bronze(p_stocks);
  v_sync := public.fn_spot_stock_fast_sync();

  RETURN QUERY SELECT
    (v_ing ->> 'items_received')::int,
    (v_ing ->> 'bronze_updated')::int,
    0,
    (v_ing ->> 'skus_not_in_bronze')::int,
    0,
    jsonb_build_object('ingest', v_ing, 'sync', v_sync, 'fluxo', 'bronze_prata_ouro');
END;
$function$
