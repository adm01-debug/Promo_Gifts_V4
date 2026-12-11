CREATE OR REPLACE FUNCTION public.fn_image_pipeline_freshness(p_days integer DEFAULT 3)
 RETURNS TABLE(pipeline text, last_new_image_at timestamp with time zone, days_since numeric, pending_work bigint, quarantined bigint, stale boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF session_user NOT IN ('postgres', 'supabase_admin')
     AND COALESCE((SELECT auth.role()), '') <> 'service_role'
     AND NOT public.has_role((SELECT auth.uid()), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'fn_image_pipeline_freshness: acesso negado' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH ult AS (
    SELECT upper(source_supplier) AS forn, max(created_at) AS ts
      FROM public.product_images GROUP BY 1
  ),
  base AS (
    SELECT 'asia'::text AS pipeline,
           (SELECT ts FROM ult WHERE forn = 'ASIA') AS ts,
           (SELECT count(*) FROM public.asia_image_import_queue WHERE status IN ('pending', 'uploading')) AS work,
           (SELECT count(*) FROM public.asia_image_import_queue WHERE status = 'quarantine') AS quar
    UNION ALL
    SELECT 'xbz',
           (SELECT ts FROM ult WHERE forn = 'XBZ'),
           (SELECT count(*) FROM public.xbz_gallery_staging g JOIN public.products p ON p.id = g.product_id AND p.is_active
             WHERE g.status IN ('pending', 'uploading') AND g.cf_custom_id IS NOT NULL AND g.source_url IS NOT NULL),
           (SELECT count(*) FROM public.xbz_gallery_staging WHERE status = 'quarantine')
    UNION ALL
    SELECT 'catalogo',
           (SELECT max(created_at) FROM public.product_images),
           (SELECT count(*) FROM public.products p
             WHERE p.is_active AND NOT EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = p.id AND i.is_active)),
           0::bigint
  )
  SELECT b.pipeline, b.ts,
         round(EXTRACT(epoch FROM (now() - b.ts)) / 86400, 1),
         b.work, b.quar,
         (b.work > 0 AND (b.ts IS NULL OR b.ts < now() - make_interval(days => p_days)))
    FROM base b
   ORDER BY b.pipeline;
END;
$function$
