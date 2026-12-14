CREATE OR REPLACE FUNCTION public.fn_novelties_pipeline_list(p_source text DEFAULT NULL::text, p_supplier text DEFAULT NULL::text, p_status text DEFAULT 'vigentes'::text, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(novelty_id uuid, product_id uuid, product_name text, product_sku text, supplier_code text, supplier_product_code text, source text, detected_at timestamp with time zone, expires_at timestamp with time zone, days_remaining integer, is_active boolean, is_highlighted boolean, notes text, primary_image_url text, sale_price numeric, stock_quantity integer, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_status text    := COALESCE(NULLIF(TRIM(LOWER(p_status)), ''), 'vigentes');
  v_search text    := NULLIF(TRIM(COALESCE(p_search, '')), '');
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT n.id, n.product_id, p.name, p.sku,
           n.supplier_code, n.supplier_product_code, n.source,
           n.detected_at, n.expires_at,
           CASE WHEN n.expires_at IS NULL THEN NULL
                ELSE FLOOR(EXTRACT(EPOCH FROM (n.expires_at - now())) / 86400)::integer END,
           n.is_active, n.is_highlighted, n.notes,
           p.primary_image_url, p.sale_price, p.stock_quantity,
           COUNT(*) OVER () AS total_count
      FROM public.product_novelties n
      JOIN public.products p ON p.id = n.product_id
     WHERE (p_source   IS NULL OR n.source = p_source)
       AND (p_supplier IS NULL OR n.supplier_code = p_supplier)
       AND (
         v_status = 'todas'
         OR (v_status = 'vigentes'  AND n.is_active AND (n.expires_at IS NULL OR n.expires_at > now()))
         OR (v_status = 'inativas'  AND NOT n.is_active)
         OR (v_status = 'destaques' AND n.is_highlighted)
         OR (v_status = 'expirando' AND n.is_active AND n.expires_at IS NOT NULL
             AND n.expires_at > now() AND n.expires_at <= now() + INTERVAL '7 days')
       )
       AND (
         v_search IS NULL
         OR p.name ILIKE '%' || v_search || '%'
         OR p.sku  ILIKE '%' || v_search || '%'
         OR n.supplier_product_code ILIKE '%' || v_search || '%'
       )
     ORDER BY n.detected_at DESC, n.id ASC
     LIMIT v_limit OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$
