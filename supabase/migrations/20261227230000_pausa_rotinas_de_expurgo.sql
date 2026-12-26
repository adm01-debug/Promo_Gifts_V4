-- Pausa rotinas de expurgo: os registros passam a ser guardados (ordem do dono, 25/12/2026).
-- Rollback: supabase/rollbacks/20261227230000_rollback.sql
-- Idempotente; nao apaga nada e nao muda tabela. Onde o job ou a extensao nao existem, nao faz nada.
--
-- Como religar um agendamento:
--   select cron.alter_job(jobid, active := true) from cron.job where jobname = '<nome>';
-- Como religar o trecho removido de uma rotina (ela continua rodando, so deixou de apagar):
--   reaplicar o CREATE OR REPLACE FUNCTION mais recente dela nas migrations anteriores a esta.

do $pausa$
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
      perform cron.alter_job(alvo.jobid, active := false);
    end loop;
  end loop;
end
$pausa$;

-- Rotinas que fazem trabalho do sistema e tambem apagavam: troca somente o comando que apaga,
-- preservando o restante da definicao em vigor (dono, permissoes e search_path inclusos).
do $rotinas$
declare
  r record;
  alvo regprocedure;
  def text;
begin
  for r in
    select * from (values
      ('public.cleanup_security_logs()',
       'delete\s+?from\s+?(?:public\.)?(?:public_token_failures|bot_detection_log|admin_audit_log|ip_access_control)\M.*?returning\s+?1',
       'SELECT 1 WHERE false',
       'delete\s+from\s+(public\.)?(public_token_failures|bot_detection_log|admin_audit_log|ip_access_control)\M'),
      ('public.cleanup_old_logs(integer)',
       'delete\s+?from\s+?(?:public\.|internal\.)?(?:system_logs)\M.*?;',
       'PERFORM 1 WHERE false;',
       'delete\s+from\s+(public\.|internal\.)?(system_logs)\M'),
      ('public.process_notifications_queue(integer)',
       'delete\s+?from\s+?(?:public\.|internal\.)?(?:workspace_notifications)\M.*?;',
       'PERFORM 1 WHERE false;',
       'delete\s+from\s+(public\.|internal\.)?(workspace_notifications)\M'),
      ('public.fn_run_pipeline_health_check()',
       'delete\s+?from\s+?(?:public\.|internal\.)?(?:pipeline_health_log)\M.*?;',
       'PERFORM 1 WHERE false;',
       'delete\s+from\s+(public\.|internal\.)?(pipeline_health_log)\M'),
      ('public.purge_expired_security_data()',
       'delete\s+?from\s+?(?:public\.|internal\.)?(?:login_attempts)\M.*?;',
       'PERFORM 1 WHERE false;',
       'delete\s+from\s+(public\.|internal\.)?(login_attempts)\M')
    ) as t(assinatura, comando, troca, conferencia)
  loop
    alvo := to_regprocedure(r.assinatura);
    continue when alvo is null;
    def := pg_get_functiondef(alvo);
    if def ~* r.comando then
      execute regexp_replace(def, r.comando, r.troca, 'gi');
    end if;
    if pg_get_functiondef(alvo) ~* r.conferencia then
      raise exception 'pausa de expurgo nao aplicada em %', r.assinatura;
    end if;
  end loop;
end
$rotinas$;
