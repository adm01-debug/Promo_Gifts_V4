CREATE OR REPLACE FUNCTION public.fn_spot_catalog_deactivate_absent(p_run_id uuid, p_items jsonb, p_min_ratio numeric DEFAULT 0.9)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_sup        uuid := public.fn_resolve_supplier('STRICKER');
  v_feed_refs  int;
  v_base_refs  int;
  v_deact      int := 0;
  v_react      int := 0;
BEGIN
  IF p_run_id IS NULL THEN
    RAISE EXCEPTION 'fn_spot_catalog_deactivate_absent: p_run_id obrigatorio';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'fn_spot_catalog_deactivate_absent: p_items deve ser array jsonb';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS pg_temp.spot_catalog_feed_ref (ref text PRIMARY KEY) ON COMMIT DROP;
  TRUNCATE pg_temp.spot_catalog_feed_ref;

  INSERT INTO pg_temp.spot_catalog_feed_ref (ref)
  SELECT DISTINCT btrim(e.item->>'ProdReference')
  FROM jsonb_array_elements(p_items) AS e(item)
  WHERE NULLIF(btrim(e.item->>'ProdReference'), '') IS NOT NULL
  ON CONFLICT DO NOTHING;

  SELECT count(*) INTO v_feed_refs FROM pg_temp.spot_catalog_feed_ref;

  SELECT count(DISTINCT spr.raw_data->>'ProdReference') INTO v_base_refs
  FROM public.supplier_products_raw spr
  WHERE spr.supplier_id = v_sup
    AND spr.raw_data->>'ProdReference' IS NOT NULL;

  -- TRAVA: feed truncado/parcial nunca desativa catalogo. 0 de 0 tambem barra.
  IF v_base_refs > 0
     AND v_feed_refs::numeric < ceil(v_base_refs * p_min_ratio) THEN
    RETURN jsonb_build_object(
      'skipped', 'feed_truncado',
      'feed_refs', v_feed_refs,
      'base_refs', v_base_refs,
      'min_ratio', p_min_ratio);
  END IF;

  WITH alvo AS (
    SELECT p.id, p.supplier_reference
    FROM public.products p
    WHERE p.supplier_id = v_sup
      AND COALESCE(p.is_active, true)
      AND p.supplier_reference IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM pg_temp.spot_catalog_feed_ref f WHERE f.ref = p.supplier_reference
      )
  ), upd AS (
    UPDATE public.products p
       SET is_active = false
      FROM alvo a
     WHERE p.id = a.id
    RETURNING p.supplier_reference
  ), hist AS (
    INSERT INTO public.spot_catalog_absent_log (run_id, supplier_reference, action)
    SELECT p_run_id, upd.supplier_reference, 'deactivated' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_deact FROM hist;

  -- Reativacao: so para produto que ESTE mecanismo desativou e que voltou ao feed.
  WITH voltaram AS (
    SELECT DISTINCT l.supplier_reference AS ref
    FROM public.spot_catalog_absent_log l
    WHERE l.action = 'deactivated'
      AND NOT EXISTS (
        SELECT 1 FROM public.spot_catalog_absent_log r
        WHERE r.action = 'reactivated'
          AND r.supplier_reference = l.supplier_reference
          AND r.detected_at > l.detected_at
      )
  ), alvo AS (
    SELECT p.id, p.supplier_reference
    FROM public.products p
    JOIN voltaram v ON v.ref = p.supplier_reference
    WHERE p.supplier_id = v_sup
      AND NOT COALESCE(p.is_active, true)
      AND EXISTS (
        SELECT 1 FROM pg_temp.spot_catalog_feed_ref f WHERE f.ref = p.supplier_reference
      )
  ), upd AS (
    UPDATE public.products p
       SET is_active = true
      FROM alvo a
     WHERE p.id = a.id
    RETURNING p.supplier_reference
  ), hist AS (
    INSERT INTO public.spot_catalog_absent_log (run_id, supplier_reference, action)
    SELECT p_run_id, upd.supplier_reference, 'reactivated' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_react FROM hist;

  RETURN jsonb_build_object(
    'desativados', v_deact,
    'reativados', v_react,
    'feed_refs', v_feed_refs,
    'base_refs', v_base_refs,
    'min_ratio', p_min_ratio
  );
END;
$function$
