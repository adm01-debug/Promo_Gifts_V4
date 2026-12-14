CREATE OR REPLACE FUNCTION public.fn_admin_spot_removed_sweep(p_dry_run boolean DEFAULT true, p_window_hours integer DEFAULT 72)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_hours integer := LEAST(GREATEST(COALESCE(p_window_hours, 72), 6), 720);
  v_supplier_id uuid;
  v_skus text[];
  v_last_sync timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel admin ou superior' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  SELECT max(last_synced_at) INTO v_last_sync
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id;

  SELECT array_agg(supplier_sku)
    INTO v_skus
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id
     AND supplier_sku IS NOT NULL
     AND last_synced_at >= now() - make_interval(hours => v_hours);

  RETURN public.fn_mark_removed_from_spot(v_skus, COALESCE(p_dry_run, true))
         || jsonb_build_object('window_hours', v_hours, 'last_synced_at', v_last_sync);
END;
$function$
