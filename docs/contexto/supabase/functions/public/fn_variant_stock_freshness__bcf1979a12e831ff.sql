CREATE OR REPLACE FUNCTION public.fn_variant_stock_freshness(p_variant_ids uuid[])
 RETURNS TABLE(variant_id uuid, stock_synced_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Lê só do bronze. `stock_synced_at` nulo nunca foi sincronizado: a variante
  -- simplesmente não aparece no resultado e o front cai em "sem informação".
  SELECT s.variant_id, max(s.stock_synced_at) AS stock_synced_at
    FROM public.supplier_products_raw s
   WHERE s.variant_id = ANY (p_variant_ids)
     AND s.stock_synced_at IS NOT NULL
   GROUP BY s.variant_id;
$function$
