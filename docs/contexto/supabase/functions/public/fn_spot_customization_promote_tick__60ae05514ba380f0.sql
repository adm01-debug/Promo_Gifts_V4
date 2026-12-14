CREATE OR REPLACE FUNCTION public.fn_spot_customization_promote_tick(p_supplier_id uuid DEFAULT 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid)
 RETURNS jsonb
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
$function$
