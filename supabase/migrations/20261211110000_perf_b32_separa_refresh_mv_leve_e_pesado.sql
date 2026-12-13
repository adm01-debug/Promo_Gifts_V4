-- Migration: 20261211110000_perf_b32_separa_refresh_mv_leve_e_pesado
-- Bloco 3.2 do plano Medallion (Opção A, v3.3), parte aprovada sem janela: separar o refresh diário das MVs em
-- um job LEVE (catálogo, o que o site lê) e um PESADO (analytics).
--
-- Rollback: supabase/rollbacks/20261211110000_rollback.sql
--
-- Causa (leitura de produção em 13/12/2026, somente leitura):
--   * o cron 234 `refresh-all-materialized-views` ('38 9 * * *', statement_timeout 600 s) chama
--     public.refresh_all_materialized_views(), que refaz 7 MVs em UMA transação; última execução ~410 s.
--     Qualquer MV lenta segura todas as outras e o refresh do catálogo só acontece 1x/dia
--     (era a cada 2 h até a CRON-005 de 14/11, que cortou para diário por causa do timeout).
--   * TRABALHO DOBRADO: duas dessas 7 MVs já têm cron próprio — analytics.mv_stock_velocity (cron 259, a cada 8 h) e
--     analytics.mv_product_intelligence (cron 144, a cada 6 h). A velocity é a mais cara (lê stock_daily_summary, ~3,5 M linhas).
--
-- O que muda (nenhum dado é tocado; nenhuma MV, tabela ou índice é criado, alterado ou removido):
--   1. public.fn_refresh_mv_catalogo(): mv_product_cards, mv_product_compositions, mv_material_group_stats e
--      categories_tree_visual (as 4 que o site lê e que NÃO têm cron próprio). Cron NOVO `refresh-mv-catalogo`,
--      '28 */2 * * *' (volta à cadência de antes da CRON-005, agora barata), sob fn_cron_safe_run (chave 9260320).
--      O job novo nasce com o mesmo estado ativo/inativo do cron 234 (não liga nada que estivesse desligado).
--   2. public.fn_refresh_mv_analytics(): mv_media_health + (velocity e intelligence SÓ se não houver cron próprio ATIVO,
--      para não refazer à toa). O cron 234 continua com o mesmo nome, schedule, chave 47 e teto de 600 s; só troca o comando
--      para chamar a função de analytics.
--   3. public.refresh_all_materialized_views() NÃO é alterada (continua refazendo as 7, para chamada manual); a migration
--      confere o md5 dela para provar que as duas funções novas cobrem exatamente as mesmas 7 MVs.
--
-- Trava de deriva: md5(pg_get_functiondef) de refresh_all_materialized_views tem de ser o lido em produção em 13/12/2026
--   (1597bace30ce933a317d0bd447501828, search_path 'public') ou o do baseline/depois da 20261223130000
--   (2066801284d5f038f20c31afd2d52fce, search_path 'public, analytics'); outro valor aborta. Mesmo critério para o comando
--   do cron 234: só altera se for exatamente o lido em produção (ou já o novo).

DO $mig$
DECLARE
  c_all_sig   constant text := 'public.refresh_all_materialized_views()';
  c_md5_prod  constant text := '1597bace30ce933a317d0bd447501828';
  c_md5_base  constant text := '2066801284d5f038f20c31afd2d52fce';
  c_mvs       constant text[] := ARRAY['analytics.categories_tree_visual', 'analytics.mv_material_group_stats', 'analytics.mv_media_health',
                                       'analytics.mv_product_cards', 'analytics.mv_product_compositions', 'analytics.mv_product_intelligence',
                                       'analytics.mv_stock_velocity'];
  v_oid       oid;
  v_def       text;
  v_md5       text;
  v_mvs       text[];
BEGIN
  -- Trava de deriva da função que as duas novas particionam
  v_oid := to_regprocedure(c_all_sig);
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'MV-3.2: % não existe', c_all_sig;
  END IF;
  v_def := pg_get_functiondef(v_oid);
  v_md5 := md5(v_def);
  IF v_md5 NOT IN (c_md5_prod, c_md5_base) THEN
    RAISE EXCEPTION 'MV-3.2 deriva: % tem md5 % (esperado % = produção 13/12/2026 ou % = baseline). Reler pg_get_functiondef: se entrou/saiu MV, refazer a divisão.',
      c_all_sig, v_md5, c_md5_prod, c_md5_base;
  END IF;
  -- Cobertura: as MVs do corpo são exatamente as 7 que as duas funções novas refazem
  SELECT array_agg(DISTINCT m[1] ORDER BY m[1]) INTO v_mvs
    FROM regexp_matches(v_def, 'REFRESH MATERIALIZED VIEW (?:CONCURRENTLY )?(analytics\.[a-z_]+);', 'g') AS m;
  IF v_mvs IS DISTINCT FROM c_mvs THEN
    RAISE EXCEPTION 'MV-3.2 deriva: MVs de % = %, esperado %', c_all_sig, v_mvs, c_mvs;
  END IF;
END
$mig$;

-- 1) LEVE: MVs de catálogo que o site lê e que não têm cron próprio (nomes qualificados: nada depende do search_path)
CREATE OR REPLACE FUNCTION public.fn_refresh_mv_catalogo()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'analytics', 'pg_temp'
 SET work_mem TO '64MB'
AS $function$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_cards;
  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_compositions;
  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_material_group_stats;
  -- sem índice único utilizável na definição original: refresh normal (milissegundos; mantém o comportamento de antes)
  REFRESH MATERIALIZED VIEW analytics.categories_tree_visual;
  RAISE LOG '[fn_refresh_mv_catalogo] Concluído (4 MVs) em %', clock_timestamp();
END;
$function$;

-- 2) PESADO: analytics. velocity PRIMEIRO (product_intelligence lê a velocity). Pula o que já tem cron próprio ATIVO.
CREATE OR REPLACE FUNCTION public.fn_refresh_mv_analytics()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'analytics', 'pg_temp'
 SET work_mem TO '64MB'
AS $function$
DECLARE
  v_vel_proprio boolean := false;
  v_int_proprio boolean := false;
BEGIN
  -- Só pula quando VÊ um cron ativo dedicado à MV (cron 259 / cron 144). Sem pg_cron, sem visibilidade ou cron inativo: refaz
  -- (o erro para o lado seguro é refazer à toa, nunca deixar a MV sem refresh).
  IF to_regclass('cron.job') IS NOT NULL THEN
    SELECT coalesce(bool_or(position('REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_stock_velocity' IN j.command) > 0), false),
           coalesce(bool_or(position('REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_intelligence' IN j.command) > 0), false)
      INTO v_vel_proprio, v_int_proprio
      FROM cron.job j
     WHERE j.active;
  END IF;

  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_media_health;
  IF v_vel_proprio THEN
    RAISE LOG '[fn_refresh_mv_analytics] mv_stock_velocity pulada: cron próprio ativo';
  ELSE
    REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_stock_velocity;
  END IF;
  IF v_int_proprio THEN
    RAISE LOG '[fn_refresh_mv_analytics] mv_product_intelligence pulada: cron próprio ativo';
  ELSE
    REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_intelligence;
  END IF;
  RAISE LOG '[fn_refresh_mv_analytics] Concluído (velocity própria=%, intelligence própria=%) em %', v_vel_proprio, v_int_proprio, clock_timestamp();
END;
$function$;

COMMENT ON FUNCTION public.fn_refresh_mv_catalogo() IS
  'Bloco 3.2 (13/12/2026): refresh LEVE das MVs de catálogo lidas pelo site (cards, compositions, material_group_stats, categories_tree_visual). Cron refresh-mv-catalogo, a cada 2 h. As 7 MVs de refresh_all_materialized_views() = esta (4) + fn_refresh_mv_analytics() (3).';
COMMENT ON FUNCTION public.fn_refresh_mv_analytics() IS
  'Bloco 3.2 (13/12/2026): refresh PESADO de analytics (mv_media_health, mv_stock_velocity, mv_product_intelligence), cron 234 refresh-all-materialized-views. Pula velocity/intelligence quando existe cron próprio ativo (259 / 144).';

-- Mesma ACL de refresh_all_materialized_views(): só service_role (e o dono, que roda o cron). Default privileges do Supabase
-- concedem a anon/authenticated na criação: revogar explicitamente.
REVOKE ALL ON FUNCTION public.fn_refresh_mv_catalogo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_refresh_mv_analytics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_refresh_mv_catalogo() TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_refresh_mv_analytics() TO service_role;

-- 3) Crons (só se pg_cron existir: o ambiente de replay do drift-check pode não ter)
DO $cron$
DECLARE
  c_cmd_antigo  constant text := $c$SET statement_timeout = '600s'; SELECT public.fn_cron_safe_run(47::bigint, 'SELECT public.refresh_all_materialized_views();', 600000, 'refresh-all-mvs');$c$;
  c_cmd_pesado  constant text := $c$SET statement_timeout = '600s'; SELECT public.fn_cron_safe_run(47::bigint, 'SELECT public.fn_refresh_mv_analytics();', 600000, 'refresh-mv-analytics');$c$;
  c_cmd_leve    constant text := $c$SET statement_timeout = '110s'; SELECT public.fn_cron_safe_run(9260320::bigint, 'SELECT public.fn_refresh_mv_catalogo();', 100000, 'mv-catalogo');$c$;
  c_sched_leve  constant text := '28 */2 * * *';
  v_jobid   bigint;
  v_cmd     text;
  v_active  boolean;
  v_leve_id bigint;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'MV-3.2: pg_cron ausente; funções criadas, crons não alterados';
    RETURN;
  END IF;

  SELECT jobid, command, active INTO v_jobid, v_cmd, v_active FROM cron.job WHERE jobname = 'refresh-all-materialized-views';
  IF v_jobid IS NULL THEN
    RAISE NOTICE 'MV-3.2: job refresh-all-materialized-views não existe; crons não alterados';
    RETURN;
  END IF;

  IF v_cmd = c_cmd_pesado THEN
    RAISE NOTICE 'MV-3.2: job % já chama fn_refresh_mv_analytics; pulando', v_jobid;
  ELSIF v_cmd = c_cmd_antigo THEN
    PERFORM cron.alter_job(v_jobid, command => c_cmd_pesado);
    RAISE NOTICE 'MV-3.2: job % (refresh-all-materialized-views) agora chama fn_refresh_mv_analytics', v_jobid;
  ELSE
    RAISE EXCEPTION 'MV-3.2: job % tem comando diferente do lido em produção em 13/12/2026: [%]; nada foi alterado', v_jobid, v_cmd;
  END IF;

  -- job leve novo; nasce com o mesmo estado ativo/inativo do 234
  SELECT jobid INTO v_leve_id FROM cron.job WHERE jobname = 'refresh-mv-catalogo';
  IF v_leve_id IS NULL THEN
    v_leve_id := cron.schedule('refresh-mv-catalogo', c_sched_leve, c_cmd_leve);
  ELSE
    PERFORM cron.alter_job(v_leve_id, schedule => c_sched_leve, command => c_cmd_leve);
  END IF;
  PERFORM cron.alter_job(v_leve_id, active => v_active);
  RAISE NOTICE 'MV-3.2: job refresh-mv-catalogo (jobid %) %, schedule %', v_leve_id, CASE WHEN v_active THEN 'ativo' ELSE 'INATIVO (herdou o estado do 234)' END, c_sched_leve;
END
$cron$;

-- Pós-check fail-closed
DO $post$
BEGIN
  IF to_regprocedure('public.fn_refresh_mv_catalogo()') IS NULL OR to_regprocedure('public.fn_refresh_mv_analytics()') IS NULL THEN
    RAISE EXCEPTION 'MV-3.2 pós-check: função nova ausente';
  END IF;
  IF has_function_privilege('anon', 'public.fn_refresh_mv_catalogo()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.fn_refresh_mv_catalogo()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fn_refresh_mv_analytics()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.fn_refresh_mv_analytics()', 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
                 WHERE p.oid IN ('public.fn_refresh_mv_catalogo()'::regprocedure, 'public.fn_refresh_mv_analytics()'::regprocedure) AND a.grantee = 0) THEN
    RAISE EXCEPTION 'MV-3.2 pós-check: função nova com EXECUTE para anon/authenticated/PUBLIC';
  END IF;
END
$post$;
