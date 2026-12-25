-- Rollback de 20261227230000_pausa_rotinas_de_expurgo.sql
-- Religa os agendamentos pausados e devolve as rotinas a definicao anterior (volta a apagar).

do $rb$
declare
  nome text;
  alvo record;
begin
  if to_regclass('cron.job') is null
     or to_regprocedure('cron.alter_job(bigint,text,text,text,text,boolean)') is null then
    return;
  end if;
  foreach nome in array array[
    'app_vitals_purge_weekly',
    'ci-vitality-retention',
    'cleanup-notifications',
    'cleanup-skipped-backfill-items',
    'cleanup-webhook-logs-daily',
    'dispatcher-log-cleanup',
    'frontend-telemetry-retention',
    'kill_switch_hits_purge_weekly',
    'magazine-cleanup-nightly',
    'pipeline-run-log-purge-weekly'
  ] loop
    for alvo in execute 'select jobid from cron.job where jobname = $1' using nome loop
      perform cron.alter_job(alvo.jobid, active := true);
    end loop;
  end loop;
end
$rb$;

CREATE OR REPLACE FUNCTION public.cleanup_old_logs(p_days_to_keep integer DEFAULT 90)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM public.system_logs
    WHERE created_at < NOW() - (p_days_to_keep || ' days')::INTERVAL;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    RETURN v_deleted_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cleanup_security_logs()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _token_failures_deleted      int := 0;
  _bot_log_deleted             int := 0;
  _audit_log_deleted           int := 0;
  _client_errors_deleted       int := 0;
  _ip_expired_deleted          int := 0;
BEGIN
  WITH d AS (
    DELETE FROM public.public_token_failures 
    WHERE created_at < now() - INTERVAL '90 days' RETURNING 1
  )
  SELECT count(*) INTO _token_failures_deleted FROM d;

  WITH d AS (
    DELETE FROM public.bot_detection_log 
    WHERE created_at < now() - INTERVAL '90 days' RETURNING 1
  )
  SELECT count(*) INTO _bot_log_deleted FROM d;

  -- admin_audit_log: auditoria nunca é apagada por idade (regra do dono). A chave
  -- admin_audit_log_deleted continua no retorno, sempre 0.

  -- client_error: retenção agressiva de 7 dias (ruído de dev)
  WITH d AS (
    DELETE FROM public.admin_audit_log 
    WHERE action = 'client_error'
      AND created_at < now() - INTERVAL '7 days'
    RETURNING 1
  )
  SELECT count(*) INTO _client_errors_deleted FROM d;

  WITH d AS (
    DELETE FROM public.ip_access_control
    WHERE expires_at IS NOT NULL AND expires_at < now() - INTERVAL '30 days'
    RETURNING 1
  )
  SELECT count(*) INTO _ip_expired_deleted FROM d;

  RETURN jsonb_build_object(
    'ok',                                true,
    'ran_at',                            now(),
    'public_token_failures_deleted',     _token_failures_deleted,
    'bot_detection_log_deleted',         _bot_log_deleted,
    'admin_audit_log_deleted',           _audit_log_deleted,
    'client_errors_purged',              _client_errors_deleted,
    'ip_access_control_expired_deleted', _ip_expired_deleted
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_run_pipeline_health_check()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_results    jsonb;
  v_critical   bigint;
  v_warning    bigint;
  v_ok         bigint;
BEGIN
  -- Coletar resultados
  SELECT
    jsonb_agg(jsonb_build_object(
      'check', check_name, 'status', status, 'value', value, 'target', target
    )),
    COUNT(*) FILTER (WHERE status='CRITICAL'),
    COUNT(*) FILTER (WHERE status='WARNING'),
    COUNT(*) FILTER (WHERE status='OK')
  INTO v_results, v_critical, v_warning, v_ok
  FROM fn_pipeline_health_monitor();

  -- Registrar no log
  INSERT INTO public.pipeline_health_log (critical_count, warning_count, ok_count, results)
  VALUES (v_critical, v_warning, v_ok, COALESCE(v_results, '[]'::jsonb));

  -- Limpar logs antigos (manter apenas 7 dias)
  DELETE FROM public.pipeline_health_log
  WHERE checked_at < NOW() - INTERVAL '7 days';
END $function$;

CREATE OR REPLACE FUNCTION public.process_notifications_queue(p_limit integer DEFAULT 500)
 RETURNS TABLE(id uuid, user_id uuid, title text, message text, type text, category text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  -- Atomically claim notifications that are:
  --   a) not yet confirmed delivered (dispatched_at IS NULL), AND
  --   b) either never claimed or whose claim lease has expired.
  -- Sets a 15-minute lease; does NOT set dispatched_at.
  -- dispatched_at is set only by confirm_notifications_dispatched() after delivery.
  RETURN QUERY
    WITH claimed AS (
      SELECT wn.id
      FROM public.workspace_notifications wn
      WHERE wn.dispatched_at IS NULL
        AND (
          wn.dispatch_claim_expires_at IS NULL
          OR wn.dispatch_claim_expires_at < NOW()
        )
      ORDER BY wn.created_at ASC
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
    )
    UPDATE public.workspace_notifications wn
    SET dispatch_claim_expires_at = NOW() + INTERVAL '15 minutes'
    FROM claimed
    WHERE wn.id = claimed.id
    RETURNING wn.id, wn.user_id, wn.title, wn.message, wn.type, wn.category, wn.created_at;

  -- Purge confirmed-delivered notifications older than 90 days.
  -- Rows with dispatched_at IS NULL are never deleted here.
  -- Guard is_read = true so unread notifications (inactive users, etc.)
  -- are never silently discarded before the user has seen them.
  DELETE FROM public.workspace_notifications
  WHERE dispatched_at IS NOT NULL
    AND is_read = true
    AND created_at < NOW() - INTERVAL '90 days';
END;
$function$;

CREATE OR REPLACE FUNCTION public.purge_expired_security_data()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_purged_step_up integer;
  v_purged_logins  integer;
BEGIN
  v_purged_step_up := public.purge_expired_step_up_artifacts();

  DELETE FROM public.login_attempts
   WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_purged_logins = ROW_COUNT;

  -- Telemetria leve em audit_log para diagnóstico futuro
  PERFORM 1; -- placeholder; o ROW_COUNT serve aos logs do cron
END;
$function$;
