CREATE OR REPLACE FUNCTION public.fn_novelties_by_source()
 RETURNS TABLE(source text, total bigint, vigentes bigint, ultima_deteccao timestamp with time zone, dias_sem_novidade integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT COALESCE(n.source, 'sem fonte')::text,
           COUNT(*)::bigint,
           COUNT(*) FILTER (WHERE n.is_active)::bigint,
           MAX(n.detected_at),
           FLOOR(EXTRACT(EPOCH FROM (now() - MAX(n.detected_at))) / 86400)::integer
      FROM public.product_novelties n
     GROUP BY COALESCE(n.source, 'sem fonte')
     ORDER BY MAX(n.detected_at) DESC NULLS LAST;
END;
$function$
