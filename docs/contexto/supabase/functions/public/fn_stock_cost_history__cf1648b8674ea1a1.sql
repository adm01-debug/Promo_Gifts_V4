CREATE OR REPLACE FUNCTION public.fn_stock_cost_history(p_product_id uuid, p_days integer DEFAULT 90, p_supplier_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(summary_date date, custo_medio_ponderado numeric, estoque_total bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    s.summary_date,
    round(
      sum(s.cost_price_close * s.stock_close)::numeric
        / nullif(sum(s.stock_close), 0),
      4
    ) AS custo_medio_ponderado,
    sum(s.stock_close)::bigint AS estoque_total
  FROM public.stock_daily_summary s
  WHERE public.is_supervisor_or_above((SELECT auth.uid()))
    AND s.product_id = p_product_id
    AND s.summary_date >= (current_date - LEAST(GREATEST(p_days, 1), 365))
    AND s.cost_price_close IS NOT NULL
    AND s.stock_close > 0
    AND (p_supplier_id IS NULL OR s.supplier_id = p_supplier_id)
  GROUP BY s.summary_date
  ORDER BY s.summary_date;
$function$
