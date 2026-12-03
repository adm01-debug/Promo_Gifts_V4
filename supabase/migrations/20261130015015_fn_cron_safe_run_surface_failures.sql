-- Migration: 20261130015015_fn_cron_safe_run_surface_failures
-- fn_cron_safe_run passa a propagar falha real para cron.job_run_details em
-- vez de sempre devolver RETURN (sucesso), mesmo quando a query falhou.
--
-- Causa: nos blocos WHEN query_canceled e WHEN OTHERS, a funcao faz
-- RAISE WARNING (so log) e depois RETURN format(...) com o texto do erro.
-- RETURN sempre marca a chamada como bem-sucedida para quem a invoca --
-- cron.job_run_details.status fica 'succeeded' mesmo numa falha real, e o
-- texto do erro so aparece em return_message, que ninguem monitora
-- ativamente. 62 jobs em cron.job usam esta funcao (achado P0 #31 da
-- auditoria de 2026-11-28: "60 tarefas agendadas reportam 'ok' mesmo
-- quando falham").
--
-- Fix: troca o RETURN dos dois blocos de erro por RAISE EXCEPTION,
-- preservando a mesma mensagem ja formatada. cron.job_run_details passa a
-- registrar 'failed' com essa mensagem. O caso SKIP (lock já em uso por
-- execução concorrente) NAO muda -- continua RETURN, porque não é falha.
--
-- Nao muda o SQL que cada job executa, nem a frequencia de agendamento --
-- so torna uma falha real visivel em cron.job_run_details em vez de
-- aparecer como sucesso. pg_cron nao reexecuta automaticamente num job que
-- falhou (sem retry-on-fail); a proxima execucao segue o cron normal.
--
-- Rollback: supabase/rollbacks/20261130015015_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply:
--   SELECT fn_cron_safe_run(999999, 'SELECT 1/0', 1000, 'teste');
--   -- deve levantar excecao (nao retornar string "ERRO: ...").
--   SELECT status, return_message FROM cron.job_run_details
--   WHERE command ILIKE '%fn_cron_safe_run%' ORDER BY start_time DESC LIMIT 5;
--   -- proxima falha real deve aparecer como status='failed'.

CREATE OR REPLACE FUNCTION public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer DEFAULT 45000, p_job_label text DEFAULT 'cron'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE v_start timestamptz := clock_timestamp(); v_duration_ms int;
BEGIN
  IF NOT pg_try_advisory_xact_lock(p_key) THEN
    RETURN format('[%s] SKIP: job ainda em execução (lock=%s)', p_job_label, p_key);
  END IF;
  EXECUTE format('SET LOCAL statement_timeout = %L', p_timeout_ms || 'ms');
  EXECUTE p_sql;
  v_duration_ms := EXTRACT(EPOCH FROM (clock_timestamp() - v_start)) * 1000;
  RETURN format('[%s] OK: %sms', p_job_label, v_duration_ms);
EXCEPTION
  WHEN query_canceled THEN
    RAISE WARNING 'fn_cron_safe_run [%] TIMEOUT após %ms (limite=%ms)', p_job_label,
      EXTRACT(EPOCH FROM (clock_timestamp() - v_start))::int * 1000, p_timeout_ms;
    RAISE EXCEPTION '[%] TIMEOUT após %ms (limite=%ms)', p_job_label,
      EXTRACT(EPOCH FROM (clock_timestamp() - v_start))::int * 1000, p_timeout_ms;
  WHEN OTHERS THEN
    RAISE WARNING 'fn_cron_safe_run [%] ERRO: %', p_job_label, SQLERRM;
    RAISE EXCEPTION '[%] ERRO: %', p_job_label, SQLERRM;
END; $function$;
