CREATE OR REPLACE FUNCTION public.fn_dev_ci_vitality(p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_uid   uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 24), 1), 200);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'snapshots', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', s.id,
               'checked_at', s.checked_at,
               'verdict', s.verdict,
               'reason', s.reason,
               'runs_total', s.runs_total,
               'runs_em_fila', s.runs_em_fila,
               'runs_fila_antiga', s.runs_fila_antiga,
               'runs_startup_failure', s.runs_startup_failure,
               'horas_sem_sucesso', s.horas_sem_sucesso,
               'workflows_sem_sucesso', s.workflows_sem_sucesso,
               'detalhe', s.detalhe
             ) ORDER BY s.checked_at DESC)
        FROM (
          SELECT * FROM public.ci_vitality_snapshots ORDER BY checked_at DESC LIMIT v_limit
        ) s
    ), '[]'::jsonb),
    'alerts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', a.id,
               'verdict', a.verdict,
               'reason', a.reason,
               'aberto_em', a.aberto_em,
               'resolvido_em', a.resolvido_em,
               'detalhe', a.detalhe
             ) ORDER BY a.aberto_em DESC)
        FROM (
          SELECT * FROM public.ci_vitality_alerts
           WHERE resolvido_em IS NULL
           ORDER BY aberto_em DESC LIMIT v_limit
        ) a
    ), '[]'::jsonb)
  );
END;
$function$
