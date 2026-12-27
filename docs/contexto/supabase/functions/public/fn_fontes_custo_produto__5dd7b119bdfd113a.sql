CREATE OR REPLACE FUNCTION public.fn_fontes_custo_produto(p_product_id uuid)
 RETURNS TABLE(variant_id uuid, supplier_id uuid, supplier_sku text, cost_price numeric, your_price numeric, list_price numeric, lead_time_days integer, min_order_qty integer, is_preferred boolean, is_active boolean, stock_main_warehouse integer, stock_other_warehouses integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT v.variant_id, v.supplier_id, v.supplier_sku::text, v.cost_price, v.your_price,
         v.list_price, v.lead_time_days, v.min_order_qty, v.is_preferred,
         v.is_active, v.stock_main_warehouse, v.stock_other_warehouses
  FROM public.product_variants pv
  JOIN public.variant_supplier_sources v ON v.variant_id = pv.id
  WHERE (SELECT public.is_supervisor_or_above((SELECT auth.uid())))
    AND pv.product_id = p_product_id
    AND pv.is_active;
$function$
