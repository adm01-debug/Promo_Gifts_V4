CREATE OR REPLACE FUNCTION public.fn_variant_stock_freshness(p_variant_ids uuid[])
 RETURNS TABLE(variant_id uuid, stock_synced_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Le so do Ouro (variant_supplier_sources). Sem carimbo (NULL) a variante nao aparece no resultado e o front mostra
  -- "sem data de sincronizacao": XBZ ainda nao carimbada e fornecedor manual ficam "desconhecido", nunca "fresco".
  SELECT v.variant_id, max(v.stock_synced_at) AS stock_synced_at
    FROM public.variant_supplier_sources v
   WHERE v.variant_id = ANY (p_variant_ids)
     AND v.stock_synced_at IS NOT NULL
     AND v.stock_synced_at <= now()
   GROUP BY v.variant_id;
$function$
