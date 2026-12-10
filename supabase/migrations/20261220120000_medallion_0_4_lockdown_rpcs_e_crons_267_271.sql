-- Migration: 20261220120000_medallion_0_4_lockdown_rpcs_e_crons_267_271
-- Bloco 0.4 do plano Medallion (Opção A): lockdown das RPCs internas da esteira (as 7 do plano + 23 achadas em produção + 3 deprecadas abertas)
-- e correção dos crons 253, 267 e 271.
--
-- Rollback: supabase/rollbacks/20261220120000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 10/12/2026; fonte: vivo/funcoes.json do coordenador e consulta ao vivo):
--  1. 33 funções internas da esteira Bronze -> Prata -> Ouro têm EXECUTE para anon (e, pelo baseline 20261208120000,
--     também para authenticated; duas tinham ainda PUBLIC): as 7 do plano (fn_import_stock_from_spot, fn_promote_supplier,
--     fn_promote_variants_of_parent, fn_standardize_raw, fn_standardize_variant, fn_xbz_to_silver, fn_xbz_batch_to_silver)
--     e 26 outras (23 listadas pelo coordenador + as deprecadas fn_process_staged_product, fn_normalize_silver_all e fn_enrich_packaging_post_promote, sem chamador). Todas SECURITY INVOKER (risco menor que o do plano, mas são internas: qualquer visitante chama
--     /rest/v1/rpc/<nome>). Chamadores legítimos com anon/authenticated: NENHUM (src/**, supabase/functions/**, scripts,
--     .github, crons, views, policies, defaults, outros repositórios: 0; as funções SQL que as chamam são SECURITY DEFINER
--     [rodam como postgres] ou só são chamáveis por service_role/postgres; os 2 gatilhos INVOKER que usam
--     fn_xbz_derive_materials ficam em tabelas onde authenticated não tem policy de escrita). Ver corpo da PR.
--  2. Cron 267 `reconcile-category-products-count` chama fn_cron_safe_run(NULL::bigint, ...). pg_try_advisory_xact_lock(NULL)
--     devolve NULL, o `IF NOT NULL` não dispara e o job roda SEM trava. Chave nova: 9267001 (nenhum outro job nem migration usa).
--  3. Cron 253 `purge-expired-restock-dates` e cron 323 `spot-stock-collect-dispatch` usam a MESMA chave de lock (112): um
--     pula quando o outro roda. O 253 passa a usar 9253001 (livre). Comando anterior do 253, para o rollback:
--       SELECT public.fn_cron_safe_run(112::bigint, 'SELECT public.fn_purge_expired_restock_dates(false);', 44000, 'purge-restock-dates');
--  4. Cron 271 `cleanup-log-tables-weekly` roda `DELETE FROM public.cron_job_run_details_archive ...`. A tabela NÃO existe
--     (to_regclass = NULL em produção, conferido pelo coordenador; ausente do baseline e do inventário; o job falha 100% em 7 dias).
--     O cron 27 (`cron_job_run_details_purge_weekly`) NÃO cobre esse job: ele limpa cron.job_run_details, outra tabela.
--     Desagendar não apaga dado. Comando anterior, para reagendar no rollback:
--       schedule '7 3 * * 0'
--       SELECT public.fn_cron_safe_run(50::bigint,
--           'DELETE FROM public.cron_job_run_details_archive WHERE end_time < now() - interval ''90 days'';',
--           44000, 'cleanup-log-weekly');
--
-- O que faz:
--  A. REVOKE EXECUTE de PUBLIC, anon, authenticated e GRANT EXECUTE a service_role (postgres é dono) nas 33 funções.
--     Cada uma só é tocada se a assinatura existir (to_regprocedure); senão RAISE NOTICE e segue. Não muda corpo.
--  B. Trava de deriva de fn_cron_safe_run (md5 do pg_get_functiondef vivo) e cron.alter_job por jobname: 267 troca
--     NULL::bigint por 9267001::bigint; 253 troca 112::bigint por 9253001::bigint (schedule e demais campos intocados).
--  C. fn_cron_safe_run passa a recusar p_key NULL (RAISE EXCEPTION). Único chamador com NULL era o 267.
--  D. Cron 271 desagendado por jobname somente se a tabela que ele limpa não existe (to_regclass IS NULL) e o comando ainda
--     é o que apaga dela. Se a tabela existir, o job fica (a falha dele é só registrada na PR).
-- Idempotente: 2ª execução não muda nada.

-- ---------------------------------------------------------------------------------------------------------------
-- A. Lockdown das 33 RPCs internas da esteira
-- ---------------------------------------------------------------------------------------------------------------
DO $lockdown$
DECLARE
  v_sig text;
  v_oid regprocedure;
  v_sigs text[] := ARRAY[
    'public.fn_asia_enrich_parent(uuid,text)',
    'public.fn_asia_wp_to_canonical(jsonb)',
    'public.fn_import_product_properties(uuid,text,text,text)',
    'public.fn_import_spot_image(text,text,text,integer,integer,integer)',
    'public.fn_import_stock_from_spot(jsonb)',
    'public.fn_import_stock_xbz(text)',
    'public.fn_import_xbz_image(uuid,text,text,text,integer,integer,integer)',
    'public.fn_ingest_asia_page(jsonb)',
    'public.fn_ingest_asia_product(jsonb)',
    'public.fn_promote_category_fallback(text)',
    'public.fn_promote_packaging_to_gold(uuid,integer)',
    'public.fn_promote_supplier(uuid,integer)',
    'public.fn_promote_variants_of_parent(uuid,text)',
    'public.fn_spot_batch_to_silver(integer)',
    'public.fn_spot_image_list(text,text)',
    'public.fn_spot_split_list(text)',
    'public.fn_spot_to_silver(uuid)',
    'public.fn_standardize_parent(uuid,text)',
    'public.fn_standardize_raw(uuid,text)',
    'public.fn_standardize_variant(uuid)',
    'public.fn_xbz_batch_to_silver(integer)',
    'public.fn_xbz_derive_materials(text,text)',
    'public.fn_xbz_enrich_gold_extractors(uuid,integer,boolean)',
    'public.fn_xbz_enrich_gold_extractors(uuid,integer)',
    'public.fn_xbz_enrich_stock(uuid,text,numeric,numeric,boolean,numeric)',
    'public.fn_xbz_extract_min_quantity(jsonb)',
    'public.fn_xbz_parse_price(text,text)',
    'public.fn_xbz_site_collect(integer)',
    'public.fn_xbz_site_tick(integer,integer,integer,text)',
    'public.fn_xbz_to_silver(uuid)',
    'public.fn_enrich_packaging_post_promote(uuid,integer)',
    'public.fn_normalize_silver_all()',
    'public.fn_process_staged_product(uuid)'
  ];
BEGIN
  -- As 7 do plano: fn_import_stock_from_spot, fn_promote_supplier, fn_promote_variants_of_parent, fn_standardize_raw,
  -- fn_standardize_variant, fn_xbz_to_silver, fn_xbz_batch_to_silver.
  FOREACH v_sig IN ARRAY v_sigs LOOP
    v_oid := to_regprocedure(v_sig);
    IF v_oid IS NULL THEN
      RAISE NOTICE 'lockdown: % não existe; pulada', v_sig;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_oid);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_oid);
  END LOOP;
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
-- B3. Cron 253 (por jobname): chave de lock 112 (dividida com o cron 323) -> 9253001. Schedule intocado.
-- ---------------------------------------------------------------------------------------------------------------
DO $cron253$
DECLARE
  v_jobid bigint;
  v_cmd   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'purge-expired-restock-dates';
  IF NOT FOUND THEN
    RAISE NOTICE 'cron 253: job purge-expired-restock-dates não existe; nada a fazer';
    RETURN;
  END IF;
  IF v_cmd !~ 'fn_cron_safe_run\(\s*112::bigint\s*,' THEN
    RAISE NOTICE 'cron 253: comando não usa a chave 112; nada a fazer';
    RETURN;
  END IF;
  PERFORM cron.alter_job(job_id := v_jobid,
    command := regexp_replace(v_cmd, '(fn_cron_safe_run\(\s*)112::bigint(\s*,)', '\1' || '9253001::bigint' || '\2'));
  RAISE NOTICE 'cron 253: chave 9253001 aplicada (jobid atual %)', v_jobid;
END
$cron253$;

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
-- D. Cron 271: desagendar só se a tabela que ele limpa não existe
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
  PERFORM cron.unschedule(v_jobid);
  RAISE NOTICE 'cron 271: cleanup-log-tables-weekly desagendado (tabela alvo public.cron_job_run_details_archive inexistente)';
END
$cron271$;
