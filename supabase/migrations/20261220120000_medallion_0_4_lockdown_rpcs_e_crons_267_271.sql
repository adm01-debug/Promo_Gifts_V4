-- Migration: 20261220120000_medallion_0_4_lockdown_rpcs_e_crons_267_271
-- Bloco 0.4 do plano Medallion (Opção A): lockdown das 7 RPCs internas da esteira e correção dos crons 267 e 271.
--
-- Rollback: supabase/rollbacks/20261220120000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 10/12/2026 ~17h30; fonte: vivo/funcoes.json do coordenador):
--  1. As 7 funções abaixo são internas (esteira Bronze -> Prata -> Ouro), mas têm EXECUTE para anon e authenticated
--     (proacl = {postgres, authenticated, service_role, anon}; fn_import_stock_from_spot na ordem postgres,
--     service_role, anon, authenticated). Qualquer visitante pode chamá-las por /rest/v1/rpc/<nome>.
--     Chamadores legítimos com anon/authenticated: NENHUM (src/**, supabase/functions/**, scripts, .github, crons e
--     os outros repositórios em ~/projetos: 0 chamadas; as funções SQL que as chamam são SECURITY DEFINER ou só são
--     chamáveis por service_role/postgres; ver corpo da PR).
--  2. Cron 267 `reconcile-category-products-count` chama fn_cron_safe_run(NULL::bigint, ...). pg_try_advisory_xact_lock(NULL)
--     devolve NULL, o `IF NOT NULL` não dispara e o job roda SEM trava (sobrepõe a si mesmo). Chave nova: 9267001
--     (nenhum outro job nem migration usa; conferido em main e nas branches abertas).
--  3. Cron 271 `cleanup-log-tables-weekly` roda `DELETE FROM public.cron_job_run_details_archive ...`. A tabela não
--     existe (ausente do baseline 20261208120000 e do inventario/estado/banco.json, 408 tabelas; o job falha 100% em 7 dias).
--     Comando anterior, para reagendar no rollback:
--       schedule '7 3 * * 0'
--       SELECT public.fn_cron_safe_run(50::bigint,
--           'DELETE FROM public.cron_job_run_details_archive WHERE end_time < now() - interval ''90 days'';',
--           44000, 'cleanup-log-weekly');
--     A limpeza de logs de cron que existe de fato é o cron `cron_job_run_details_purge_weekly` (jobid 27, domingo 04:00,
--     apaga cron.job_run_details > 14 dias). Desagendar cron não apaga dado.
--
-- O que faz:
--  A. REVOKE EXECUTE de PUBLIC, anon, authenticated e GRANT EXECUTE a service_role (postgres é dono) nas 7 funções.
--     Cada uma só é tocada se a assinatura existir (to_regprocedure); senão RAISE NOTICE e segue. Não muda corpo.
--  B. Trava de deriva de fn_cron_safe_run (md5 do pg_get_functiondef vivo) e cron.alter_job do 267 por jobname
--     trocando NULL::bigint por 9267001::bigint (schedule e demais campos intocados).
--  C. fn_cron_safe_run passa a recusar p_key NULL (RAISE EXCEPTION). Único chamador com NULL era o 267 (conferido nos
--     149 jobs do baseline e nas migrations das branches abertas).
--  D. Cron 271 desagendado por jobname, só se: a tabela não existe (to_regclass IS NULL), o comando ainda é o que
--     apaga dela e o cron 27 existe e está ativo.
-- Idempotente: 2ª execução não muda nada.

-- ---------------------------------------------------------------------------------------------------------------
-- A. Lockdown das 7 RPCs internas
-- ---------------------------------------------------------------------------------------------------------------
DO $lockdown$
BEGIN
  IF to_regprocedure('public.fn_import_stock_from_spot(jsonb)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_import_stock_from_spot(jsonb) não existe; pulada';
  END IF;

  IF to_regprocedure('public.fn_promote_supplier(uuid,integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_promote_supplier(uuid, integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_promote_supplier(uuid, integer) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_promote_supplier(uuid,integer) não existe; pulada';
  END IF;

  IF to_regprocedure('public.fn_promote_variants_of_parent(uuid,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_promote_variants_of_parent(uuid, text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_promote_variants_of_parent(uuid, text) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_promote_variants_of_parent(uuid,text) não existe; pulada';
  END IF;

  IF to_regprocedure('public.fn_standardize_raw(uuid,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_standardize_raw(uuid, text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_raw(uuid, text) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_standardize_raw(uuid,text) não existe; pulada';
  END IF;

  IF to_regprocedure('public.fn_standardize_variant(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_standardize_variant(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_variant(uuid) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_standardize_variant(uuid) não existe; pulada';
  END IF;

  IF to_regprocedure('public.fn_xbz_to_silver(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_xbz_to_silver(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_to_silver(uuid) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_xbz_to_silver(uuid) não existe; pulada';
  END IF;

  IF to_regprocedure('public.fn_xbz_batch_to_silver(integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_xbz_batch_to_silver(integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_batch_to_silver(integer) TO service_role;
  ELSE
    RAISE NOTICE 'lockdown: public.fn_xbz_batch_to_silver(integer) não existe; pulada';
  END IF;
END
$lockdown$;

-- ---------------------------------------------------------------------------------------------------------------
-- B1. Trava de deriva de fn_cron_safe_run: só segue se a definição viva for a usada como base (ou já a nova)
-- ---------------------------------------------------------------------------------------------------------------
DO $deriva$
DECLARE
  v_oid  regprocedure := to_regprocedure('public.fn_cron_safe_run(bigint,text,integer,text)');
  v_md5  text;
BEGIN
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'deriva: fn_cron_safe_run(bigint,text,integer,text) não existe em produção';
  END IF;
  v_md5 := md5(pg_get_functiondef(v_oid));
  IF v_md5 NOT IN ('4536ef251928bd8c57f000ead3ad9579',   -- base: definição viva em 10/12/2026
                   '0de572eaecd4ebbab36999dc27b792ac') THEN                  -- já com a trava de chave nula (reexecução)
    RAISE EXCEPTION 'deriva: fn_cron_safe_run em produção difere da base usada (esperado 4536ef251928bd8c57f000ead3ad9579, achado %)', v_md5;
  END IF;
END
$deriva$;

-- ---------------------------------------------------------------------------------------------------------------
-- B2. Cron 267 (por jobname, nunca jobid fixo): NULL::bigint -> 9267001::bigint. Schedule intocado.
-- ---------------------------------------------------------------------------------------------------------------
DO $cron267$
DECLARE
  v_jobid bigint;
  v_cmd   text;
  v_new   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'reconcile-category-products-count';
  IF NOT FOUND THEN
    RAISE NOTICE 'cron 267: job reconcile-category-products-count não existe; nada a fazer';
    RETURN;
  END IF;
  IF v_cmd !~ 'fn_cron_safe_run\(\s*NULL::bigint\s*,' THEN
    IF v_cmd ~* 'fn_cron_safe_run\(\s*NULL\M' THEN
      RAISE EXCEPTION 'deriva: cron reconcile-category-products-count chama fn_cron_safe_run com NULL em formato inesperado: %', v_cmd;
    END IF;
    RAISE NOTICE 'cron 267: comando já sem chave NULL; nada a fazer';
    RETURN;
  END IF;
  v_new := regexp_replace(v_cmd, '(fn_cron_safe_run\(\s*)NULL::bigint(\s*,)', '\1' || '9267001::bigint' || '\2');
  PERFORM cron.alter_job(job_id := v_jobid, command := v_new);
  RAISE NOTICE 'cron 267: chave 9267001 aplicada (jobid atual %)', v_jobid;
END
$cron267$;

-- ---------------------------------------------------------------------------------------------------------------
-- C. fn_cron_safe_run recusa p_key NULL (corpo vivo + a verificação; resto idêntico)
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer DEFAULT 45000, p_job_label text DEFAULT 'cron'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE v_start timestamptz := clock_timestamp(); v_duration_ms int;
BEGIN
  IF p_key IS NULL THEN
    RAISE EXCEPTION 'fn_cron_safe_run [%]: p_key nulo — pg_try_advisory_xact_lock(NULL) não trava e o job rodaria sem exclusão mútua', p_job_label;
  END IF;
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

-- ---------------------------------------------------------------------------------------------------------------
-- D. Cron 271: desagendar só se a tabela que ele limpa não existe e o cron 27 cobre a limpeza de logs de cron
-- ---------------------------------------------------------------------------------------------------------------
DO $cron271$
DECLARE
  v_jobid bigint;
  v_cmd   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'cleanup-log-tables-weekly';
  IF NOT FOUND THEN
    RAISE NOTICE 'cron 271: job cleanup-log-tables-weekly não existe; nada a fazer';
    RETURN;
  END IF;
  IF to_regclass('public.cron_job_run_details_archive') IS NOT NULL THEN
    RAISE NOTICE 'cron 271: public.cron_job_run_details_archive EXISTE; job mantido (relatar ao dono)';
    RETURN;
  END IF;
  IF position('cron_job_run_details_archive' IN v_cmd) = 0 THEN
    RAISE NOTICE 'cron 271: comando não limpa mais cron_job_run_details_archive; job mantido';
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron_job_run_details_purge_weekly' AND active) THEN
    RAISE NOTICE 'cron 271: cron_job_run_details_purge_weekly (27) ausente ou inativo; job mantido';
    RETURN;
  END IF;
  PERFORM cron.unschedule(v_jobid);
  RAISE NOTICE 'cron 271: cleanup-log-tables-weekly desagendado (tabela alvo inexistente; limpeza coberta pelo cron 27)';
END
$cron271$;
