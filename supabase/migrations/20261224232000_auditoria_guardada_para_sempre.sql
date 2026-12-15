-- Migration: 20261224232000_auditoria_guardada_para_sempre
-- Regra do dono (14 e 15/12/2026): nenhuma informação é apagada do sistema.
--
-- Rollback: supabase/rollbacks/20261224232000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 15/12/2026):
--  - cleanup_security_logs() apaga admin_audit_log com mais de 90 dias. Nenhuma linha foi alcançada
--    ainda (a mais antiga é de 02/10/2026); a primeira é alcançada em 31/12/2026 03:30 UTC. 21.268 linhas.
--  - Três rotinas agendadas apagam retorno do CRM e esvaziam lixeiras:
--      purge_crm_callback_events_daily    17 3 * * *  SELECT public.purge_old_crm_callback_events();
--      cleanup-expired-favorites-trash    15 2 * * *  DELETE FROM public.favorite_items_trash WHERE expires_at IS NOT NULL AND expires_at < now();
--      cleanup-expired-collections-trash  25 2 * * *  SELECT public.fn_cron_safe_run(9008003::bigint, 'SELECT public.cleanup_expired_collection_trash();', 30000, 'cleanup-coll-trash');
--
-- O que faz:
--  1. tira essas três rotinas da agenda (nenhuma função é removida);
--  2. recria cleanup_security_logs() sem o DELETE de 90 dias em admin_audit_log. Continuam: client_error
--     com 7 dias (ruído técnico), public_token_failures, bot_detection_log e ip_access_control. Mesmo
--     retorno, mesmas chaves, mesmas permissões. O cron cleanup-security-logs segue na agenda.
-- Nenhuma linha de dado é tocada.

DO $agenda$
DECLARE
  _nome text;
BEGIN
  -- Replay em banco sem pg_cron: não há agenda para limpar.
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente, nada a desagendar';
    RETURN;
  END IF;

  FOREACH _nome IN ARRAY ARRAY[
    'purge_crm_callback_events_daily',
    'cleanup-expired-favorites-trash',
    'cleanup-expired-collections-trash'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = _nome) THEN
      PERFORM cron.unschedule(_nome);
      RAISE NOTICE 'cron: desagendado %', _nome;
    ELSE
      RAISE NOTICE 'cron: % já ausente', _nome;
    END IF;
  END LOOP;
END
$agenda$;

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

REVOKE ALL ON FUNCTION public.cleanup_security_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_security_logs() TO service_role;
