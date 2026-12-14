-- Rollback: 20261211110000_perf_b32_separa_refresh_mv_leve_e_pesado
-- Devolve o cron 234 ao comando exato lido em produção em 13/12/2026 (refresh_all_materialized_views, 600 s),
-- remove o cron novo refresh-mv-catalogo e as duas funções criadas pela migration. refresh_all_materialized_views()
-- nunca foi alterada. Nenhuma MV, tabela, índice ou linha é tocada. Só reverte o cron 234 se o comando atual ainda é o
-- aplicado pela migration; qualquer outro comando é deixado como está (e as funções ficam, porque o cron ainda as usa).
DO $rb$
DECLARE
  c_cmd_antigo constant text := $c$SET statement_timeout = '600s'; SELECT public.fn_cron_safe_run(47::bigint, 'SELECT public.refresh_all_materialized_views();', 600000, 'refresh-all-mvs');$c$;
  c_cmd_pesado constant text := $c$SET statement_timeout = '600s'; SELECT public.fn_cron_safe_run(47::bigint, 'SELECT public.fn_refresh_mv_analytics();', 600000, 'refresh-mv-analytics');$c$;
  v_jobid bigint;
  v_cmd   text;
  v_ainda_usa boolean := false;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'refresh-all-materialized-views';
    IF v_jobid IS NULL THEN
      RAISE NOTICE 'ROLLBACK 20261211110000: job refresh-all-materialized-views não existe; pulando';
    ELSIF v_cmd = c_cmd_antigo THEN
      RAISE NOTICE 'ROLLBACK 20261211110000: job % já no comando original; pulando', v_jobid;
    ELSIF v_cmd = c_cmd_pesado THEN
      PERFORM cron.alter_job(v_jobid, command => c_cmd_antigo);
    ELSE
      v_ainda_usa := position('fn_refresh_mv_' IN v_cmd) > 0;
      RAISE NOTICE 'ROLLBACK 20261211110000: job % tem comando diferente do aplicado pela migration; não alterado', v_jobid;
    END IF;
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'refresh-mv-catalogo';
  END IF;

  IF v_ainda_usa THEN
    RAISE NOTICE 'ROLLBACK 20261211110000: funções fn_refresh_mv_* mantidas (cron ainda as usa)';
  ELSE
    DROP FUNCTION IF EXISTS public.fn_refresh_mv_catalogo();
    DROP FUNCTION IF EXISTS public.fn_refresh_mv_analytics();
  END IF;
END
$rb$;
