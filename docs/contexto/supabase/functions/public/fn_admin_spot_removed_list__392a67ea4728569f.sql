CREATE OR REPLACE FUNCTION public.fn_admin_spot_removed_list(p_limit integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 200), 1), 1000);
  v_supplier_id uuid;
  v_total integer;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel admin ou superior' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  SELECT count(*) INTO v_total
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id AND removed_from_api = true;

  RETURN jsonb_build_object(
    'total', v_total,
    'items', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object(
                 'id', x.id,
                 'supplier_sku', x.supplier_sku,
                 'removed_at', x.removed_at,
                 'last_synced_at', x.last_synced_at,
                 'variant_sku', pv.sku,
                 'product_id', p.id,
                 'product_name', p.name
               )
               ORDER BY x.removed_at DESC NULLS LAST, x.supplier_sku
             )
        FROM (
          SELECT id, supplier_sku, removed_at, last_synced_at, variant_id
            FROM public.variant_supplier_sources
           WHERE supplier_id = v_supplier_id AND removed_from_api = true
           ORDER BY removed_at DESC NULLS LAST, supplier_sku
           LIMIT v_limit
        ) x
        LEFT JOIN public.product_variants pv ON pv.id = x.variant_id
        LEFT JOIN public.products p ON p.id = pv.product_id
    ), '[]'::jsonb)
  );
END;
$function$
