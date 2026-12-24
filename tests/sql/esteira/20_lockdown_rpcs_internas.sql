-- Cenário 20: lockdown das 33 RPCs internas da esteira + crons 253, 267 e 271 (Bloco 0.4, migration 20261220120000).
-- Roda em BEGIN ... ROLLBACK. Só chama como anon/authenticated funções que o banco JÁ recusou por ACL (nunca executa
-- função ainda aberta): sem a migration as verificações dão FAIL (é o defeito), sem efeito colateral.
-- Para ver o "depois" sem aplicar nada: APLICAR=".../20261220120000_medallion_0_4_lockdown_rpcs_e_crons_267_271.sql" tests/sql/esteira/run.sh <banco> 20_lockdown_rpcs_internas.sql
-- Saída (mesmo formato da bateria): STATUS|fornecedor|cenário|detalhe. Usa a tabela temporária própria _res_lock.
BEGIN;
\ir _lib.sql
SET LOCAL client_min_messages = warning;
CREATE TEMP TABLE _res_lock (n serial, fornecedor text, cenario text, status text, detalhe text);
DO $teste$
DECLARE
  v_sig text; v_oid regprocedure; v_ok boolean; v_state text; v_job record; v_role text; v_call text; v_args text;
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
  FOREACH v_sig IN ARRAY v_sigs LOOP
    v_oid := to_regprocedure(v_sig);
    IF v_oid IS NULL THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.1 ' || v_sig, 'SKIP', 'função não existe neste banco');
      CONTINUE;
    END IF;
    -- 20.1 ACL: sem anon/authenticated/PUBLIC, com service_role
    v_ok := NOT has_function_privilege('anon', v_oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', v_oid, 'EXECUTE')
            AND has_function_privilege('service_role', v_oid, 'EXECUTE')
            AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = v_oid AND a.grantee = 0);
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
      VALUES ('global', '20.1 ACL ' || v_sig, CASE WHEN v_ok THEN 'PASS' ELSE 'FAIL' END,
              (SELECT coalesce(proacl::text, 'NULL (padrão)') FROM pg_proc WHERE oid = v_oid));
    -- 20.2 chamada real como anon e authenticated: permission denied (42501). Só chama se a ACL já nega.
    SELECT string_agg(CASE t.typname WHEN 'uuid' THEN 'gen_random_uuid()' WHEN 'text' THEN quote_literal('x')
             WHEN 'jsonb' THEN quote_literal('{}') || '::jsonb' WHEN 'bool' THEN 'false' ELSE '0' END || '::' || format_type(a.typ, NULL), ', ' ORDER BY a.ord)
      INTO v_args
      FROM pg_proc p, unnest(p.proargtypes::oid[]) WITH ORDINALITY a(typ, ord), pg_type t
     WHERE p.oid = v_oid AND t.oid = a.typ;
    v_call := format('SELECT %s(%s)', v_oid::regproc, coalesce(v_args, ''));
    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF has_function_privilege(v_role, v_oid, 'EXECUTE') THEN
        v_state := 'ainda tem EXECUTE (não chamada)';
      ELSE
        v_state := 'executou';
        BEGIN
          EXECUTE format('SET LOCAL ROLE %I', v_role);
          EXECUTE v_call;
          v_state := 'executou sem erro';
        EXCEPTION WHEN insufficient_privilege THEN v_state := 'permission denied';
                  WHEN ambiguous_function THEN v_state := 'ambigua';
                  WHEN OTHERS THEN v_state := 'erro ' || SQLSTATE || ' (executou)';
        END;
        RESET ROLE;
      END IF;
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', format('20.2 %s chama %s', v_role, v_sig),
                CASE v_state WHEN 'permission denied' THEN 'PASS' WHEN 'ambigua' THEN 'SKIP' ELSE 'FAIL' END,
                CASE v_state WHEN 'ambigua' THEN 'sobrecarga com default: a chamada por nome é ambígua; ACL conferida em 20.1' ELSE v_state END);
    END LOOP;
  END LOOP;

  -- 20.3 service_role ainda executa (chamada inofensiva: função deprecada que só devolve 0/0)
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
    -- 20.4c executor de SQL arbitrário como postgres: nem anon nem authenticated (20261224200000)
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
      VALUES ('global', '20.4c fn_cron_safe_run fechada para anon/authenticated',
              CASE WHEN NOT has_function_privilege('authenticated', 'public.fn_cron_safe_run(bigint,text,integer,text)'::regprocedure, 'EXECUTE')
                    AND NOT has_function_privilege('anon', 'public.fn_cron_safe_run(bigint,text,integer,text)'::regprocedure, 'EXECUTE')
                   THEN 'PASS' ELSE 'FAIL' END,
              'authenticated=' || has_function_privilege('authenticated', 'public.fn_cron_safe_run(bigint,text,integer,text)'::regprocedure, 'EXECUTE')::text
              || ' anon=' || has_function_privilege('anon', 'public.fn_cron_safe_run(bigint,text,integer,text)'::regprocedure, 'EXECUTE')::text);
  END IF;

  IF to_regclass('cron.job') IS NULL THEN
    INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.5 crons', 'SKIP', 'pg_cron ausente neste banco');
  ELSE
    -- 20.5 cron 267: sem NULL na chave, schedule intocado
    SELECT command, schedule INTO v_job FROM cron.job WHERE jobname = 'reconcile-category-products-count';
    IF NOT FOUND THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.5 cron 267', 'SKIP', 'job não existe neste banco');
    ELSE
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.5 cron 267 sem chave NULL', CASE WHEN v_job.command !~* 'fn_cron_safe_run\(\s*NULL' AND v_job.command ~ 'fn_cron_safe_run\(\s*9267001::bigint' THEN 'PASS' ELSE 'FAIL' END,
                'schedule=' || v_job.schedule || ' cmd=' || left(replace(v_job.command, E'\n', ' '), 120));
    END IF;

    -- 20.7 cron 253 e 323 não dividem mais a chave de lock
    SELECT command, schedule INTO v_job FROM cron.job WHERE jobname = 'purge-expired-restock-dates';
    IF NOT FOUND THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe) VALUES ('global', '20.7 cron 253', 'SKIP', 'job não existe neste banco');
    ELSE
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.7 cron 253 com chave própria', CASE WHEN v_job.command ~ 'fn_cron_safe_run\(\s*9253001::bigint' THEN 'PASS' ELSE 'FAIL' END,
                'schedule=' || v_job.schedule || ' cmd=' || left(replace(v_job.command, E'\n', ' '), 120));
    END IF;
    SELECT command INTO v_job FROM cron.job WHERE jobname = 'spot-stock-collect-dispatch';
    IF FOUND THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.7b cron 323 mantém a chave 112', CASE WHEN v_job.command ~ 'fn_cron_safe_run\(\s*112::bigint' THEN 'PASS' ELSE 'FAIL' END, left(replace(v_job.command, E'\n', ' '), 120));
    END IF;

    -- 20.6 cron 271: some só se a tabela alvo não existe; se existe, fica
    -- 20.8 expiracao automatica de pedidos de desconto (migration 20261214100000)
    IF to_regprocedure('public.fn_expire_discount_approval_requests(interval,integer)') IS NULL THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.8 fn_expire_discount_approval_requests', 'SKIP', 'funcao nao existe neste banco');
    ELSE
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.8a ACL fechada para anon/authenticated',
                CASE WHEN NOT has_function_privilege('authenticated', 'public.fn_expire_discount_approval_requests(interval,integer)'::regprocedure, 'EXECUTE')
                      AND NOT has_function_privilege('anon', 'public.fn_expire_discount_approval_requests(interval,integer)'::regprocedure, 'EXECUTE')
                      AND has_function_privilege('service_role', 'public.fn_expire_discount_approval_requests(interval,integer)'::regprocedure, 'EXECUTE')
                     THEN 'PASS' ELSE 'FAIL' END,
                'authenticated=' || has_function_privilege('authenticated', 'public.fn_expire_discount_approval_requests(interval,integer)'::regprocedure, 'EXECUTE')::text
                || ' anon=' || has_function_privilege('anon', 'public.fn_expire_discount_approval_requests(interval,integer)'::regprocedure, 'EXECUTE')::text
                || ' service_role=' || has_function_privilege('service_role', 'public.fn_expire_discount_approval_requests(interval,integer)'::regprocedure, 'EXECUTE')::text);
      SELECT command, schedule INTO v_job FROM cron.job WHERE jobname = 'expire-discount-approval-requests';
      IF NOT FOUND THEN
        INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
          VALUES ('global', '20.8b cron expire-discount-approval-requests', 'SKIP', 'job nao existe neste banco');
      ELSE
        INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
          VALUES ('global', '20.8b cron com chave propria e sem NULL',
                  CASE WHEN v_job.command ~ 'fn_cron_safe_run\(\s*9260401::bigint' AND v_job.command !~* 'fn_cron_safe_run\(\s*NULL' THEN 'PASS' ELSE 'FAIL' END,
                  'schedule=' || v_job.schedule || ' cmd=' || left(replace(v_job.command, E'\n', ' '), 160));
      END IF;
    END IF;
    SELECT command INTO v_job FROM cron.job WHERE jobname = 'daily-expire-quotes';
    IF FOUND THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.8c daily-expire-quotes com safe_run',
                CASE WHEN v_job.command ~ 'fn_cron_safe_run\(\s*9260402::bigint' THEN 'PASS' ELSE 'FAIL' END,
                left(replace(v_job.command, E'\n', ' '), 160));
    END IF;

    IF to_regclass('public.cron_job_run_details_archive') IS NULL THEN
      INSERT INTO _res_lock(fornecedor, cenario, status, detalhe)
        VALUES ('global', '20.6 cron 271 desagendado (tabela alvo não existe)',
                CASE WHEN NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-log-tables-weekly') THEN 'PASS' ELSE 'FAIL' END, '');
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
