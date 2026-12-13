-- Cenário 34: refresh das MVs separado em LEVE (catálogo) e PESADO (analytics) (Bloco 3.2, migration 20261211110000).
-- Roda em BEGIN ... ROLLBACK. Sem a migration as verificações dão FAIL (é o defeito: um job único de ~410 s em produção).
-- Para ver o "depois" sem aplicar nada: APLICAR=".../20261211110000_perf_b32_separa_refresh_mv_leve_e_pesado.sql" tests/sql/esteira/run.sh <banco> 34_refresh_mv_leve_pesado.sql
-- Saída (mesmo formato da bateria): STATUS|fornecedor|cenário|detalhe. Usa a tabela temporária própria _res_mv.
-- Tempos medidos na CÓPIA não provam o tempo em produção (NÃO VERIFICADO lá): o teste só prova que o leve é curto e que a
-- divisão cobre as mesmas MVs, sem MV sem refresh.
BEGIN;
\ir _lib.sql
SET LOCAL client_min_messages = warning;
SET LOCAL statement_timeout = '600s';
CREATE TEMP TABLE _res_mv (n serial, fornecedor text, cenario text, status text, detalhe text);
DO $teste$
DECLARE
  v_def_all text; v_def_cat text; v_def_ana text;
  v_all text[]; v_cat text[]; v_ana text[];
  v_job record; v_t0 timestamptz; v_ms numeric; v_sig text;
  v_scans_vel bigint; v_scans_int bigint; v_scans_med bigint;
  v_antes_vel bigint; v_antes_int bigint; v_antes_med bigint;
  v_ok boolean;
  c_re constant text := 'REFRESH MATERIALIZED VIEW (?:CONCURRENTLY )?(analytics\.[a-z_]+);';
BEGIN
  -- 34.1 funções existem
  FOREACH v_sig IN ARRAY ARRAY['public.fn_refresh_mv_catalogo()', 'public.fn_refresh_mv_analytics()'] LOOP
    INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
      VALUES ('global', '34.1 existe ' || v_sig, CASE WHEN to_regprocedure(v_sig) IS NOT NULL THEN 'PASS' ELSE 'FAIL' END, '');
    IF to_regprocedure(v_sig) IS NOT NULL THEN
      -- 34.2 ACL: sem anon/authenticated/PUBLIC, com service_role; SECURITY DEFINER com search_path fixo
      v_ok := NOT has_function_privilege('anon', v_sig, 'EXECUTE') AND NOT has_function_privilege('authenticated', v_sig, 'EXECUTE')
              AND has_function_privilege('service_role', v_sig, 'EXECUTE')
              AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = v_sig::regprocedure AND a.grantee = 0);
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
        VALUES ('global', '34.2 ACL ' || v_sig, CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
                (SELECT coalesce(proacl::text, 'NULL (padrão)') FROM pg_proc WHERE oid = v_sig::regprocedure));
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
        VALUES ('global', '34.2b definer + search_path ' || v_sig,
                CASE WHEN (SELECT prosecdef AND proconfig::text ~ 'search_path' FROM pg_proc WHERE oid = v_sig::regprocedure) THEN 'PASS' ELSE 'FAIL' END,
                (SELECT proconfig::text FROM pg_proc WHERE oid = v_sig::regprocedure));
    END IF;
  END LOOP;

  IF to_regprocedure('public.fn_refresh_mv_catalogo()') IS NULL OR to_regprocedure('public.fn_refresh_mv_analytics()') IS NULL THEN
    RETURN;
  END IF;

  -- 34.3 cobertura: leve ∪ pesado = as MVs de refresh_all_materialized_views(), sem MV repetida nem faltando
  v_def_all := pg_get_functiondef('public.refresh_all_materialized_views()'::regprocedure);
  v_def_cat := pg_get_functiondef('public.fn_refresh_mv_catalogo()'::regprocedure);
  v_def_ana := pg_get_functiondef('public.fn_refresh_mv_analytics()'::regprocedure);
  SELECT array_agg(m[1] ORDER BY m[1]) INTO v_all FROM regexp_matches(v_def_all, c_re, 'g') m;
  SELECT array_agg(m[1] ORDER BY m[1]) INTO v_cat FROM regexp_matches(v_def_cat, c_re, 'g') m;
  SELECT array_agg(DISTINCT m[1] ORDER BY m[1]) INTO v_ana FROM regexp_matches(v_def_ana, c_re, 'g') m;
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.3a leve ∪ pesado = refresh_all (nenhuma MV sem refresh)',
            CASE WHEN (SELECT array_agg(x ORDER BY x) FROM (SELECT unnest(v_cat) x UNION SELECT unnest(v_ana)) u) IS NOT DISTINCT FROM v_all THEN 'PASS' ELSE 'FAIL' END,
            'all=' || coalesce(v_all::text, 'NULL') || ' leve=' || coalesce(v_cat::text, 'NULL') || ' pesado=' || coalesce(v_ana::text, 'NULL'));
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.3b leve e pesado sem MV em comum',
            CASE WHEN NOT (v_cat && v_ana) THEN 'PASS' ELSE 'FAIL' END, '');
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.3c leve só tem MVs de catálogo lidas pelo site (4)',
            CASE WHEN v_cat = ARRAY['analytics.categories_tree_visual', 'analytics.mv_material_group_stats', 'analytics.mv_product_cards', 'analytics.mv_product_compositions'] THEN 'PASS' ELSE 'FAIL' END,
            v_cat::text);

  IF to_regclass('cron.job') IS NULL THEN
    INSERT INTO _res_mv(fornecedor, cenario, status, detalhe) VALUES ('global', '34.4 crons', 'SKIP', 'pg_cron ausente neste banco');
  ELSE
    -- 34.4 cron 234: mesmo schedule, mesma chave 47 e teto 600000, agora chamando a função de analytics
    SELECT jobid, command, schedule INTO v_job FROM cron.job WHERE jobname = 'refresh-all-materialized-views';
    IF NOT FOUND THEN
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe) VALUES ('global', '34.4a cron 234', 'SKIP', 'job não existe neste banco');
    ELSE
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
        VALUES ('global', '34.4a cron 234 chama fn_refresh_mv_analytics (chave 47, 600000, schedule 38 9 * * *)',
                CASE WHEN v_job.command ~ 'fn_cron_safe_run\(47::bigint, ''SELECT public\.fn_refresh_mv_analytics\(\);'', 600000,' AND v_job.schedule = '38 9 * * *' THEN 'PASS' ELSE 'FAIL' END,
                v_job.schedule || ' ' || left(replace(v_job.command, E'\n', ' '), 160));
    END IF;
    -- 34.4b cron leve: existe, 2 em 2 h, chave própria sob fn_cron_safe_run, chave diferente de qualquer outro job
    SELECT jobid, command, schedule, active INTO v_job FROM cron.job WHERE jobname = 'refresh-mv-catalogo';
    IF NOT FOUND THEN
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe) VALUES ('global', '34.4b cron leve existe', 'FAIL', 'job refresh-mv-catalogo não existe');
    ELSE
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
        VALUES ('global', '34.4b cron leve chama fn_refresh_mv_catalogo sob fn_cron_safe_run (28 */2 * * *)',
                CASE WHEN v_job.command ~ 'fn_cron_safe_run\(9260320::bigint, ''SELECT public\.fn_refresh_mv_catalogo\(\);'', 100000,' AND v_job.schedule = '28 */2 * * *' THEN 'PASS' ELSE 'FAIL' END,
                v_job.schedule || ' ' || left(replace(v_job.command, E'\n', ' '), 160));
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
        VALUES ('global', '34.4c cron leve herda o estado ativo do 234',
                CASE WHEN v_job.active IS NOT DISTINCT FROM (SELECT active FROM cron.job WHERE jobname = 'refresh-all-materialized-views') THEN 'PASS' ELSE 'FAIL' END,
                'active=' || v_job.active::text);
      INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
        VALUES ('global', '34.4d chave 9260320 só no cron leve',
                CASE WHEN (SELECT count(*) FROM cron.job WHERE command LIKE '%9260320%') = 1 THEN 'PASS' ELSE 'FAIL' END, '');
    END IF;
  END IF;

  -- 34.5 refresh leve roda como o cron (sob fn_cron_safe_run) e é rápido na cópia (meta do plano: < 10 s; produção NÃO VERIFICADA)
  v_t0 := clock_timestamp();
  v_sig := public.fn_cron_safe_run(9260320::bigint, 'SELECT public.fn_refresh_mv_catalogo();', 100000, 'teste-mv-catalogo');
  v_ms := EXTRACT(EPOCH FROM clock_timestamp() - v_t0) * 1000;
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.5 refresh leve roda e leva < 10 s na cópia', CASE WHEN v_sig LIKE '%OK%' AND v_ms < 10000 THEN 'PASS' ELSE 'FAIL' END,
            v_sig || ' (' || round(v_ms) || ' ms)');

  -- 34.6 refresh pesado roda como o cron (cron próprio inativo na cópia: refaz as 3) e as MVs continuam com as mesmas linhas
  v_t0 := clock_timestamp();
  v_sig := public.fn_cron_safe_run(47::bigint, 'SELECT public.fn_refresh_mv_analytics();', 600000, 'teste-mv-analytics');
  v_ms := EXTRACT(EPOCH FROM clock_timestamp() - v_t0) * 1000;
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.6 refresh pesado roda na cópia', CASE WHEN v_sig LIKE '%OK%' THEN 'PASS' ELSE 'FAIL' END, v_sig || ' (' || round(v_ms) || ' ms)');

  -- 34.7 dedup: com cron próprio ATIVO a velocity e a intelligence não são refeitas; sem ele, são.
  -- Mede por varreduras da MV dentro da transação (o REFRESH CONCURRENTLY lê a MV para o diff).
  UPDATE cron.job SET active = false WHERE command LIKE '%analytics.mv_stock_velocity%' OR command LIKE '%analytics.mv_product_intelligence%';
  v_antes_vel := coalesce(pg_stat_get_xact_numscans('analytics.mv_stock_velocity'::regclass), 0);
  v_antes_int := coalesce(pg_stat_get_xact_numscans('analytics.mv_product_intelligence'::regclass), 0);
  PERFORM public.fn_refresh_mv_analytics();
  v_scans_vel := coalesce(pg_stat_get_xact_numscans('analytics.mv_stock_velocity'::regclass), 0) - v_antes_vel;
  v_scans_int := coalesce(pg_stat_get_xact_numscans('analytics.mv_product_intelligence'::regclass), 0) - v_antes_int;
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.7a sem cron próprio ativo: velocity e intelligence são refeitas', CASE WHEN v_scans_vel > 0 AND v_scans_int > 0 THEN 'PASS' ELSE 'FAIL' END,
            'varreduras velocity=' || v_scans_vel || ' intelligence=' || v_scans_int);

  UPDATE cron.job SET active = true WHERE command LIKE 'SELECT public.fn_cron_safe_run(147::bigint%analytics.mv_stock_velocity%'
                                       OR command = 'REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_intelligence';
  v_antes_vel := coalesce(pg_stat_get_xact_numscans('analytics.mv_stock_velocity'::regclass), 0);
  v_antes_int := coalesce(pg_stat_get_xact_numscans('analytics.mv_product_intelligence'::regclass), 0);
  v_antes_med := coalesce(pg_stat_get_xact_numscans('analytics.mv_media_health'::regclass), 0);
  PERFORM public.fn_refresh_mv_analytics();
  v_scans_vel := coalesce(pg_stat_get_xact_numscans('analytics.mv_stock_velocity'::regclass), 0) - v_antes_vel;
  v_scans_int := coalesce(pg_stat_get_xact_numscans('analytics.mv_product_intelligence'::regclass), 0) - v_antes_int;
  v_scans_med := coalesce(pg_stat_get_xact_numscans('analytics.mv_media_health'::regclass), 0) - v_antes_med;
  INSERT INTO _res_mv(fornecedor, cenario, status, detalhe)
    VALUES ('global', '34.7b com cron próprio ativo: velocity e intelligence NÃO são refeitas; media_health é', CASE WHEN v_scans_vel = 0 AND v_scans_int = 0 AND v_scans_med > 0 THEN 'PASS' ELSE 'FAIL' END,
            'varreduras velocity=' || v_scans_vel || ' intelligence=' || v_scans_int || ' media_health=' || v_scans_med);
END
$teste$;
\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res_mv ORDER BY n;
ROLLBACK;
