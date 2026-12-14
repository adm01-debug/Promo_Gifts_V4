CREATE OR REPLACE FUNCTION public.fn_seo_products_status(p_status text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, name text, sku text, slug text, supplier_name text, seo_score integer, seo_status text, seo_status_code text, has_meta_title text, has_meta_description text, has_good_description text, has_schema_json text, meta_title_length integer, meta_description_length integer, description_length integer, image_count bigint, images_with_alt bigint, seo_last_audit_at timestamp with time zone, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_status text    := NULLIF(TRIM(LOWER(COALESCE(p_status, ''))), '');
  v_search text    := NULLIF(TRIM(COALESCE(p_search, '')), '');
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    WITH base AS (
      SELECT v.*,
             CASE
               WHEN v.seo_status ILIKE '%timo%'   THEN 'otimo'
               WHEN v.seo_status ILIKE '%bom%'     THEN 'bom'
               WHEN v.seo_status ILIKE '%regular%' THEN 'regular'
               WHEN v.seo_status ILIKE '%ruim%'    THEN 'ruim'
               ELSE 'outro'
             END AS status_code
        FROM public.vw_products_seo_status v
    )
    SELECT b.id, b.name, b.sku, b.slug, b.supplier_name,
           b.seo_score, b.seo_status, b.status_code,
           b.has_meta_title, b.has_meta_description, b.has_good_description,
           b.has_schema_json,
           b.meta_title_length, b.meta_description_length, b.description_length,
           b.image_count, b.images_with_alt,
           b.seo_last_audit_at,
           COUNT(*) OVER () AS total_count
      FROM base b
     WHERE (v_status IS NULL OR b.status_code = v_status)
       AND (
         v_search IS NULL
         OR b.name ILIKE '%' || v_search || '%'
         OR b.sku  ILIKE '%' || v_search || '%'
       )
     ORDER BY b.seo_score ASC, b.id ASC
     LIMIT v_limit OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$
