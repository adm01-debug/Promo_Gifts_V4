-- Migration: 20261209080003_retencao_agenda_limpezas_orfas
-- Rollback: supabase/rollbacks/20261209080003_rollback.sql
--
-- Por que (órfãos cleanup_old_telemetry, cleanup_rate_limits, purge_old_rate_limits e
--   cleanup_expired_collection_trash): três tabelas de log/lixeira crescem sem retenção porque a
--   limpeza prevista nunca foi agendada. Medido em produção em 2026-12-09 (doufsxqlfjyuvxuezpln):
--     * frontend_telemetry: 143.149 linhas, a mais antiga de 2026-05-21. O gatilho
--       trigger_cleanup_telemetry (cleanup_old_telemetry, 15 dias) não existe no banco nem no baseline;
--       fn_cleanup_log_tables() (30 dias) também não está agendada.
--     * request_rate_limits: 18.620 linhas, 18.487 já fora da janela de 1 dia e sem bloqueio vigente.
--       Só existe o job vacuum-request-rate-limits (VACUUM, não apaga linha). Há três limpadores
--       duplicados e nenhum agendado: clean_old_rate_limits, cleanup_rate_limits e purge_old_rate_limits.
--     * collection_items_trash: 0 linhas hoje (a lixeira de coleções tem TTL de 30 dias por item e o
--       "cron diário a configurar" do roadmap nunca foi criado).
--
-- O que muda (três jobs em cron.job, idempotentes: unschedule por nome e schedule de novo):
--   1. frontend-telemetry-retention, diário 03:40 UTC: apaga frontend_telemetry com mais de 30 dias,
--      em lotes de até 100.000 linhas por execução (o backlog de ~143 mil linhas sai em 1 a 2 dias,
--      sem estourar o timeout de 55 s). 30 dias é a janela que o banco já adota em fn_cleanup_log_tables.
--      Não religa o gatilho por INSERT (um DELETE a cada insert é caro).
--   2. cleanup-request-rate-limits, de hora em hora no minuto 23: public.clean_old_rate_limits()
--      (janela de 1 dia, preserva bloqueios vigentes). Regra única: clean_old_rate_limits é a
--      canônica; cleanup_rate_limits (que também poda bot_detection_log em 30 dias, em conflito com
--      os 90 dias do cron cleanup-security-logs) e o wrapper purge_old_rate_limits ficam marcados
--      como duplicatas por COMMENT.
--   3. cleanup-expired-collections-trash, diário 02:25 UTC: public.cleanup_expired_collection_trash()
--      (apaga collection_items_trash com expires_at vencido).
--   Todos via fn_cron_safe_run (trava de advisory lock + statement_timeout), chaves 9008001-9008003
--   fora da faixa 1-200 já usada pelos outros jobs.
-- Segurança: purge_old_rate_limits (INVOKER, GRANT a authenticated) perde EXECUTE de authenticated:
--   chamava a clean_old_rate_limits, que só service_role executa, então já falhava para usuário logado.
-- Não altera: fn_cleanup_log_tables (apaga 10 tabelas com janelas de 7 a 180 dias; agendá-la é decisão
--   do dono), nem corpo de nenhuma função.
-- Telas: /admin/infra-ops mostra o acúmulo e a última limpeza dos 3 jobs (fn_dev_ops_infra_telemetry,
--   chave retention, migration 20261209080004).

DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname IN ('frontend-telemetry-retention',
                     'cleanup-request-rate-limits',
                     'cleanup-expired-collections-trash');

  PERFORM cron.schedule(
    'frontend-telemetry-retention',
    '40 3 * * *',
    $cmd$SELECT public.fn_cron_safe_run(9008001::bigint, $q$DELETE FROM public.frontend_telemetry WHERE ctid IN (SELECT ctid FROM public.frontend_telemetry WHERE created_at < now() - interval '30 days' LIMIT 100000)$q$, 55000, 'telemetry-retention');$cmd$
  );

  PERFORM cron.schedule(
    'cleanup-request-rate-limits',
    '23 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(9008002::bigint, 'SELECT public.clean_old_rate_limits();', 30000, 'cleanup-request-rl');$cmd$
  );

  PERFORM cron.schedule(
    'cleanup-expired-collections-trash',
    '25 2 * * *',
    $cmd$SELECT public.fn_cron_safe_run(9008003::bigint, 'SELECT public.cleanup_expired_collection_trash();', 30000, 'cleanup-coll-trash');$cmd$
  );
END $sched$;

REVOKE EXECUTE ON FUNCTION public.purge_old_rate_limits() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.cleanup_old_telemetry() IS
  'SUBSTITUÍDA (2026-12-09): função de gatilho de 15 dias cujo gatilho trigger_cleanup_telemetry nunca existiu no banco. '
  'A retenção de frontend_telemetry (30 dias) roda pelo cron frontend-telemetry-retention. Não religar por INSERT.';
COMMENT ON FUNCTION public.cleanup_rate_limits() IS
  'DUPLICATA (2026-12-09): a limpeza canônica de request_rate_limits é clean_old_rate_limits(), agendada pelo cron '
  'cleanup-request-rate-limits. Esta também poda bot_detection_log em 30 dias, em conflito com os 90 dias de cleanup-security-logs.';
COMMENT ON FUNCTION public.purge_old_rate_limits() IS
  'DUPLICATA (2026-12-09): wrapper de clean_old_rate_limits(), sem EXECUTE para authenticated. Use o cron cleanup-request-rate-limits.';
COMMENT ON FUNCTION public.clean_old_rate_limits() IS
  'Limpeza canônica de request_rate_limits (janela de 1 dia, preserva bloqueio vigente). Agendada pelo cron cleanup-request-rate-limits (de hora em hora).';
COMMENT ON FUNCTION public.cleanup_expired_collection_trash() IS
  'Apaga collection_items_trash com expires_at vencido (TTL de 30 dias por item). Agendada pelo cron cleanup-expired-collections-trash (diário).';
