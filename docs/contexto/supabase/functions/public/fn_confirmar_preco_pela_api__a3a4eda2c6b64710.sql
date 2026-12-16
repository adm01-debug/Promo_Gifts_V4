CREATE OR REPLACE FUNCTION public.fn_confirmar_preco_pela_api(p_limite integer DEFAULT 1500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_n integer;
BEGIN
  -- Origem automatica: nao trava campo (fn_products_capture_manual_edits) e o modo lote poupa os gatilhos pesados.
  PERFORM set_config('app.write_source', 'derivado', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  WITH l AS (
    SELECT r.product_id AS pid, max(r.updated_at) AS u
      FROM public.supplier_products_raw r
     WHERE r.product_id IS NOT NULL AND r.updated_at > now() - interval '3 days'
     GROUP BY 1
    UNION ALL
    SELECT v.product_id, max(r.updated_at)
      FROM public.supplier_products_raw r
      JOIN public.product_variants v ON v.supplier_sku = r.supplier_sku
      JOIN public.products p ON p.id = v.product_id AND p.supplier_id = r.supplier_id
     WHERE r.updated_at > now() - interval '3 days'
     GROUP BY 1
  ), u AS (
    SELECT pid, least(max(u), now()) AS u FROM l GROUP BY 1
  ), alvo AS (
    SELECT p.id, u.u
      FROM public.products p
      JOIN u ON u.pid = p.id
     WHERE p.is_active AND p.is_deleted IS NOT TRUE
       AND (p.price_updated_at IS NULL OR u.u > p.price_updated_at + interval '20 hours')
     ORDER BY p.price_updated_at NULLS FIRST
     LIMIT greatest(p_limite, 0)
  )
  UPDATE public.products p
     SET price_updated_at  = a.u,
         price_verified_at = greatest(COALESCE(p.price_verified_at, a.u), a.u)
    FROM alvo a
   WHERE p.id = a.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RETURN jsonb_build_object('confirmados', v_n, 'ts', now());
END;
$function$
