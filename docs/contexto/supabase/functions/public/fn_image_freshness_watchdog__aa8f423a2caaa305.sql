CREATE OR REPLACE FUNCTION public.fn_image_freshness_watchdog(p_days integer DEFAULT 3)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_msg text;
BEGIN
  IF session_user NOT IN ('postgres', 'supabase_admin') AND COALESCE((SELECT auth.role()), '') <> 'service_role' THEN
    RAISE EXCEPTION 'fn_image_freshness_watchdog: acesso negado' USING ERRCODE = '42501';
  END IF;

  SELECT string_agg(format('%s: ultima imagem nova %s (%s dias), %s esperando, %s em quarentena', f.pipeline,
                           COALESCE(f.last_new_image_at::text, 'nunca'), COALESCE(f.days_since::text, '?'), f.pending_work, f.quarantined), '; ')
    INTO v_msg
    FROM public.fn_image_pipeline_freshness(p_days) f
   WHERE f.stale;

  IF v_msg IS NOT NULL THEN
    RAISE EXCEPTION 'IMAGE_PIPELINE_STALE (sem imagem nova ha mais de % dias): %', p_days, v_msg;
  END IF;
  RETURN format('OK: nenhuma esteira de imagem parada (limite %s dias)', p_days);
END;
$function$
