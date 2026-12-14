CREATE OR REPLACE FUNCTION public.fn_dev_pipeline_health_history(p_limit integer DEFAULT 42)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 42), 1), 200);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
               jsonb_build_object(
                 'checked_at', h.checked_at,
                 'critical_count', h.critical_count,
                 'warning_count', h.warning_count,
                 'ok_count', h.ok_count,
                 'results', h.results
               )
               ORDER BY h.checked_at DESC
             )
        FROM (
          SELECT checked_at, critical_count, warning_count, ok_count, results
            FROM public.pipeline_health_log
           ORDER BY checked_at DESC
           LIMIT v_limit
        ) h
    ),
    '[]'::jsonb
  );
END;
$function$
