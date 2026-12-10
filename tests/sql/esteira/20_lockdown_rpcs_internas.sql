-- Cenário 20: lockdown das 7 RPCs internas da esteira + crons 267 e 271 (Bloco 0.4, migration 20261220120000).
-- Roda em BEGIN ... ROLLBACK, só lê o catálogo e faz chamadas que o próprio banco recusa (anon/authenticated).
-- Depende da migration 20261220120000: antes dela as verificações dão FAIL (é o defeito). Para ver o "depois" sem
-- aplicar nada: APLICAR=".../20261220120000_medallion_0_4_lockdown_rpcs_e_crons_267_271.sql" tests/sql/esteira/run.sh <banco> 20_lockdown_rpcs_internas.sql
-- Saída (mesmo formato da bateria): STATUS|fornecedor|cenário|detalhe. Usa a tabela temporária própria _res_lock.
BEGIN;
\ir _lib.sql
SET LOCAL client_min_messages = warning;
CREATE TEMP TABLE _res_lock (n serial, fornecedor text, cenario text, status text, detalhe text);
DO $teste$
DECLARE
  v_sig text; v_oid regprocedure; v_ok boolean; v_det text; v_cmd text; v_state text; v_job record;
  v_sigs text[] := ARRAY['public.fn_import_stock_from_spot(jsonb)', 'public.fn_promote_supplier(uuid,integer)',
    'public.fn_promote_variants_of_parent(uuid,text)', 'public.fn_standardize_raw(uuid,text)',
    'public.fn_standardize_variant(uuid)', 'public.fn_xbz_to_silver(uuid)', 'public.fn_xbz_batch_to_silver(integer)'];
  v_call text[] := ARRAY['SELECT * FROM public.fn_import_stock_from_spot(''[]''::jsonb)',
    'SELECT public.fn_promote_supplier(gen_random_uuid(), 0)',
    'SELECT public.fn_promote_variants_of_parent(gen_random_uuid(), ''x'')',
    'SELECT public.fn_standardize_raw(gen_random_uuid(), NULL)',
    'SELECT public.fn_standardize_variant(gen_random_uuid())',
    'SELECT public.fn_xbz_to_silver(gen_random_uuid())',
    'SELECT * FROM public.fn_xbz_batch_to_silver(0)'];
  i int; v_role text;
BEGIN
  -- 20.1 ACL das 7 funções: sem anon/authenticated/PUBLIC, com service_role
  FOR i IN 1..array_length(v_sigs, 1) LOOP
    v_sig := v_sigs[i]; v_oid := to_regprocedure(v_sig);
    IF v_oid IS NULL THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.1 ' || v_sig, 'SKIP', 'função não existe neste banco');
      CONTINUE;
    END IF;
    v_ok := NOT has_function_privilege('anon', v_oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', v_oid, 'EXECUTE')
            AND has_function_privilege('service_role', v_oid, 'EXECUTE')
            AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = v_oid AND a.grantee = 0);
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
      VALUES ('global', '20.1 ACL ' || v_sig, CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
              (SELECT coalesce(proacl::text, 'NULL (padrão)') FROM pg_proc WHERE oid = v_oid));
  END LOOP;

  -- 20.2 chamada real como anon e authenticated: permission denied (42501) em todas
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    FOR i IN 1..array_length(v_sigs, 1) LOOP
      IF to_regprocedure(v_sigs[i]) IS NULL THEN CONTINUE; END IF;
      v_state := 'executou';
      BEGIN
        EXECUTE format('SET LOCAL ROLE %I', v_role);
        EXECUTE v_call[i];
        v_state := 'executou sem erro';
      EXCEPTION WHEN insufficient_privilege THEN v_state := 'permission denied';
                WHEN OTHERS THEN v_state := 'erro ' || SQLSTATE || ' (executou)';
      END;
      RESET ROLE;
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', format('20.2 %s chama %s', v_role, v_sigs[i]), CASE WHEN v_state = 'permission denied' THEN 'PASS' ELSE 'FAIL' END, v_state);
    END LOOP;
  END LOOP;

  -- 20.3 service_role ainda executa (chamada inofensiva)
  IF to_regprocedure('public.fn_xbz_batch_to_silver(integer)') IS NOT NULL THEN
    v_state := 'ok';
    BEGIN
      SET LOCAL ROLE service_role;
      PERFORM * FROM public.fn_xbz_batch_to_silver(0);
    EXCEPTION WHEN insufficient_privilege THEN v_state := 'permission denied';
              WHEN OTHERS THEN v_state := 'erro ' || SQLSTATE;
    END;
    RESET ROLE;
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
      VALUES ('global', '20.3 service_role chama fn_xbz_batch_to_silver(0)', CASE WHEN v_state = 'ok' THEN 'PASS' ELSE 'FAIL' END, v_state);
  END IF;

  -- 20.4 fn_cron_safe_run recusa chave nula e continua rodando com chave
  IF to_regprocedure('public.fn_cron_safe_run(bigint,text,integer,text)') IS NULL THEN
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.4 fn_cron_safe_run', 'SKIP', 'função não existe neste banco');
  ELSE
    v_state := 'aceitou NULL';
    BEGIN
      PERFORM public.fn_cron_safe_run(NULL::bigint, 'SELECT 1', 1000, 'teste-null');
    EXCEPTION WHEN OTHERS THEN v_state := SQLERRM;
    END;
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
      VALUES ('global', '20.4a fn_cron_safe_run(NULL) recusa', CASE WHEN v_state LIKE '%p_key nulo%' THEN 'PASS' ELSE 'FAIL' END, left(v_state, 200));
    v_state := public.fn_cron_safe_run(9267999::bigint, 'SELECT 1', 1000, 'teste-chave');
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
      VALUES ('global', '20.4b fn_cron_safe_run(chave) executa', CASE WHEN v_state LIKE '%OK%' THEN 'PASS' ELSE 'FAIL' END, left(v_state, 200));
  END IF;

  -- 20.5 cron 267: sem NULL na chave, schedule intocado
  IF to_regclass('cron.job') IS NULL THEN
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.5 cron 267', 'SKIP', 'pg_cron ausente neste banco');
  ELSE
    SELECT command, schedule INTO v_job FROM cron.job WHERE jobname = 'reconcile-category-products-count';
    IF NOT FOUND THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.5 cron 267', 'SKIP', 'job não existe neste banco');
    ELSE
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.5 cron 267 sem chave NULL', CASE WHEN v_job.command !~* 'fn_cron_safe_run\(\s*NULL' AND v_job.command ~ 'fn_cron_safe_run\(\s*9267001::bigint' THEN 'PASS' ELSE 'FAIL' END,
                'schedule=' || v_job.schedule || ' cmd=' || left(replace(v_job.command, E'\n', ' '), 120));
    END IF;

    -- 20.6 cron 271: some só se a tabela alvo não existe; se existe, fica
    IF to_regclass('public.cron_job_run_details_archive') IS NULL THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.6 cron 271 desagendado (tabela alvo não existe)',
                CASE WHEN NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-log-tables-weekly') THEN 'PASS' ELSE 'FAIL' END,
                'cron 27 ativo: ' || EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron_job_run_details_purge_weekly' AND active));
    ELSE
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.6 cron 271 mantido (tabela alvo existe)',
                CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-log-tables-weekly') THEN 'PASS' ELSE 'FAIL' END, '');
    END IF;
  END IF;
END
$teste$;
\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res_lock ORDER BY n;
ROLLBACK;
