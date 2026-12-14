CREATE OR REPLACE FUNCTION public.fn_spot_removed_sweep_scheduled(p_dry_run boolean DEFAULT false, p_window_hours integer DEFAULT 72)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_window integer := LEAST(GREATEST(COALESCE(p_window_hours, 72), 6), 720);
  v_supplier_id uuid;
  v_skus text[];
  v_last_sync timestamptz;
  v_result jsonb;
BEGIN
  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  IF v_supplier_id IS NULL THEN
    RETURN jsonb_build_object(
      'aborted', true, 'reason', 'fornecedor_nao_encontrado',
      'dry_run', COALESCE(p_dry_run, false), 'window_hours', v_window
    );
  END IF;

  SELECT max(last_synced_at) INTO v_last_sync
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id;

  SELECT array_agg(supplier_sku) INTO v_skus
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id
     AND supplier_sku IS NOT NULL
     AND last_synced_at >= now() - make_interval(hours => v_window);

  v_result := public.fn_mark_removed_from_spot(v_skus, COALESCE(p_dry_run, false))
              || jsonb_build_object('window_hours', v_window, 'last_synced_at', v_last_sync);

  RETURN v_result;
END;
$function$
