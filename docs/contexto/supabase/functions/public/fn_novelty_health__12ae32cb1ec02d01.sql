CREATE OR REPLACE FUNCTION public.fn_novelty_health()
 RETURNS TABLE(frontend_badge_count bigint, db_pipeline_count bigint, diff bigint, total_raw bigint, stockout bigint, price_zero bigint, no_image bigint, por_source jsonb, anon_truncate bigint, auth_truncate bigint, checked_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.frontend_badge_count, v.db_pipeline_count, v.diff, v.total_raw,
           v.stockout, v.price_zero, v.no_image, v.por_source,
           v.anon_truncate, v.auth_truncate, v.checked_at
      FROM public.vw_novelty_health v;
END;
$function$
