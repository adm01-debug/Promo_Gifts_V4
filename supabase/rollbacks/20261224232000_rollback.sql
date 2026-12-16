-- Rollback de 20261224232000_auditoria_guardada_para_sempre
-- Reagenda as três rotinas e devolve o DELETE de 90 dias em admin_audit_log (estado vivo de 15/12/2026).
-- NÃO usar sem ordem do dono: volta a apagar auditoria, retorno do CRM e lixeiras.
DO $rb$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente, nada a reagendar';
    RETURN;
  END IF;
  PERFORM cron.schedule('purge_crm_callback_events_daily', '17 3 * * *', $cmd$SELECT public.purge_old_crm_callback_events();$cmd$);
  PERFORM cron.schedule('cleanup-expired-favorites-trash', '15 2 * * *', $cmd$
      DELETE FROM public.favorite_items_trash
      WHERE expires_at IS NOT NULL
        AND expires_at < now();
    $cmd$);
  PERFORM cron.schedule('cleanup-expired-collections-trash', '25 2 * * *', $cmd$SELECT public.fn_cron_safe_run(9008003::bigint, 'SELECT public.cleanup_expired_collection_trash();', 30000, 'cleanup-coll-trash');$cmd$);
END
$rb$;

CREATE OR REPLACE FUNCTION public.cleanup_security_logs()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

  -- admin_audit_log: retenção harmonizada para 90 dias (era 365d — inconsistente)
  WITH d AS (
    DELETE FROM public.admin_audit_log 
    WHERE created_at < now() - INTERVAL '90 days'
      AND action != 'client_error'
    RETURNING 1
  )
  SELECT count(*) INTO _audit_log_deleted FROM d;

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

REVOKE ALL ON FUNCTION public.cleanup_security_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_security_logs() TO service_role;
