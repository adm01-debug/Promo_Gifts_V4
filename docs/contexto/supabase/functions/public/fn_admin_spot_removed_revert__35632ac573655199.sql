CREATE OR REPLACE FUNCTION public.fn_admin_spot_removed_revert(p_source_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_supplier_id uuid;
  v_count integer;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel admin ou superior' USING ERRCODE = '42501';
  END IF;

  IF p_source_ids IS NULL OR cardinality(p_source_ids) = 0 THEN
    RETURN 0;
  END IF;

  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  UPDATE public.variant_supplier_sources
     SET removed_from_api = false,
         removed_at = NULL,
         sync_status = 'synced',
         updated_at = now()
   WHERE supplier_id = v_supplier_id
     AND removed_from_api = true
     AND id = ANY (p_source_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.product_sync_logs
    (source, status, records_processed, records_updated, payload, triggered_by, completed_at)
  VALUES (
    'spot_removed_revert', 'success', cardinality(p_source_ids), v_count,
    jsonb_build_object('source_ids', to_jsonb(p_source_ids)), v_uid, now()
  );

  RETURN v_count;
END;
$function$
