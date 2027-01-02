CREATE OR REPLACE FUNCTION public.fn_variant_stock_consult(p_variant_ids uuid[])
 RETURNS TABLE(variant_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT ultima.variant_id
    FROM (
      SELECT DISTINCT ON (r.variant_id)
             r.variant_id,
             upper(btrim(r.raw_data->>'Disponivel')) AS disponivel
        FROM public.supplier_products_raw r
        JOIN public.suppliers s ON s.id = r.supplier_id AND s.code = 'XBZ'
       WHERE r.variant_id = ANY (p_variant_ids)
         AND (auth.uid() IS NOT NULL OR auth.role() = 'service_role')
       ORDER BY r.variant_id, r.updated_at DESC, r.id
    ) ultima
   WHERE ultima.disponivel = 'CONSULTE';
$function$
