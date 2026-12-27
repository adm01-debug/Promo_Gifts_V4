-- Cenário 38 (F4e, retenção): o expurgo diário de stock_snapshots (cron 272 -> fn_purge_old_stock_snapshots)
-- ARQUIVA em public.stock_snapshots_archive em vez de apagar. Regra do dono: histórico nunca é apagado.
--   38.1 conservação: ids distintos (origem + arquivo) iguais antes e depois do purge
--   38.2 as linhas movidas são idênticas (md5 agregado por id, colunas comuns) e todas as vencidas saíram da origem
--   38.3 retorno jsonb: chaves antigas e novas; deletados = arquivados = linhas vencidas
--   38.4 segunda execução não move nada (idempotente) e o piso de 31 dias protege linhas recentes
--   38.5 ACL e RLS: função só service_role; tabela sem anon, authenticated só SELECT com RLS (não admin vê 0 linhas)
--   38.6 conferência: id já no arquivo com conteúdo DIFERENTE derruba o purge (RAISE) e nada sai da origem
--   38.7 id já no arquivo com conteúdo IDÊNTICO é aceito (não duplica, não perde)
--   38.8 o cron segue chamando a mesma função
-- Sem a migration 20261211050000 as verificações dão FAIL (é o defeito). Para ver o "depois" sem aplicar nada:
--   APLICAR=".../20261211050000_f4e_purge_stock_snapshots_arquiva_em_vez_de_apagar.sql" tests/sql/esteira/run.sh <banco> 38_f4e_purge_arquiva_snapshots.sql
-- Roda em BEGIN ... ROLLBACK; nada fica gravado.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_cut      timestamptz := now() - interval '60 days';
  v_tem      boolean := to_regclass('public.stock_snapshots_archive') IS NOT NULL;
  v_o0 bigint; v_a0 bigint; v_u0 bigint; v_o1 bigint; v_a1 bigint; v_u1 bigint;
  v_pda0 bigint; v_pda1 bigint;
  v_pre bigint; v_ret jsonb; v_ret2 jsonb; v_hpre text; v_harq text; v_restam bigint;
  v_rec0 bigint; v_rec1 bigint; v_id bigint; v_ok boolean; v_det text; v_n bigint; v_cnt bigint; v_cron text;
  v_state text; v_ainda boolean; v_sqlstate text; v_antes bigint; v_depois bigint;
BEGIN
  IF NOT v_tem THEN
    PERFORM pg_temp.rpt('Estoque', '38.1 arquivo existe (public.stock_snapshots_archive)', false,
      'tabela não existe: o purge atual apaga o histórico (defeito da F4e)');
    RETURN;
  END IF;

  -- ---------- estado inicial ----------
  SELECT count(*) INTO v_o0 FROM public.stock_snapshots;
  SELECT count(*) INTO v_a0 FROM public.stock_snapshots_archive;
  SELECT count(DISTINCT id) INTO v_u0 FROM (SELECT id FROM public.stock_snapshots UNION ALL SELECT id FROM public.stock_snapshots_archive) u;
  SELECT count(*) INTO v_pda0 FROM public.product_data_archive WHERE tabela = 'public.stock_snapshots';
  CREATE TEMP TABLE _pre AS
    SELECT id, md5((to_jsonb(s) - 'archived_at')::text) AS h
      FROM public.stock_snapshots s WHERE captured_at < v_cut;
  SELECT count(*) INTO v_pre FROM _pre;
  IF v_pre = 0 THEN
    PERFORM pg_temp.skip('Estoque', '38.x purge', 'a cópia não tem linha com mais de 60 dias; nada a medir');
    RETURN;
  END IF;

  -- ---------- 38.6 / 38.7 primeiro (cada um em sub-bloco desfeito por exceção própria) ----------
  -- 38.6: linha com o mesmo id no arquivo, conteúdo diferente
  v_state := 'não executou';
  BEGIN
    SELECT id INTO v_id FROM _pre ORDER BY id LIMIT 1;
    INSERT INTO public.stock_snapshots_archive
      (id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
       stock_main_old, stock_main_new, stock_main_delta, stock_other_old, stock_other_new, stock_other_delta,
       stock_total_old, stock_total_new, cost_price_old, cost_price_new, cost_price_delta,
       change_type, captured_at, sync_source)
    SELECT id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
           stock_main_old, COALESCE(stock_main_new, 0) + 12345, stock_main_delta, stock_other_old, stock_other_new, stock_other_delta,
           stock_total_old, stock_total_new, cost_price_old, cost_price_new, cost_price_delta,
           change_type, captured_at, sync_source
      FROM public.stock_snapshots WHERE id = v_id;
    BEGIN
      PERFORM public.fn_purge_old_stock_snapshots();
      v_state := 'executou sem erro (deveria dar RAISE)';
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE;
      v_state := 'RAISE ' || v_sqlstate;
    END;
    SELECT EXISTS (SELECT 1 FROM public.stock_snapshots WHERE id = v_id) INTO v_ainda;
    RAISE EXCEPTION 'f4e_desfaz' USING ERRCODE = 'P0001';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'f4e_desfaz' THEN v_state := 'erro inesperado: ' || SQLERRM; END IF;
  END;
  PERFORM pg_temp.rpt('Estoque', '38.6 id divergente no arquivo derruba o purge e nada sai da origem',
    v_state = 'RAISE XX001' AND COALESCE(v_ainda, false), v_state || '; linha ainda na origem: ' || COALESCE(v_ainda::text, '?'));

  -- 38.7: linha idêntica já no arquivo é aceita
  v_state := 'não executou';
  BEGIN
    SELECT id INTO v_id FROM _pre ORDER BY id LIMIT 1;
    INSERT INTO public.stock_snapshots_archive
      (id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
       stock_main_old, stock_main_new, stock_main_delta, stock_other_old, stock_other_new, stock_other_delta,
       stock_total_old, stock_total_new, cost_price_old, cost_price_new, cost_price_delta,
       change_type, captured_at, sync_source)
    SELECT id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
           stock_main_old, stock_main_new, stock_main_delta, stock_other_old, stock_other_new, stock_other_delta,
           stock_total_old, stock_total_new, cost_price_old, cost_price_new, cost_price_delta,
           change_type, captured_at, sync_source
      FROM public.stock_snapshots WHERE id = v_id;
    PERFORM public.fn_purge_old_stock_snapshots();
    SELECT count(*) INTO v_n FROM public.stock_snapshots WHERE id = v_id;
    SELECT count(*) INTO v_cnt FROM public.stock_snapshots_archive WHERE id = v_id;
    SELECT count(DISTINCT id) INTO v_u1 FROM (SELECT id FROM public.stock_snapshots UNION ALL SELECT id FROM public.stock_snapshots_archive) u;
    v_state := format('origem=%s arquivo=%s ids distintos %s -> %s', v_n, v_cnt, v_u0, v_u1);
    v_ok := v_n = 0 AND v_cnt = 1 AND v_u1 = v_u0;
    RAISE EXCEPTION 'f4e_desfaz' USING ERRCODE = 'P0001';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'f4e_desfaz' THEN v_ok := false; v_state := 'erro inesperado: ' || SQLERRM; END IF;
  END;
  PERFORM pg_temp.rpt('Estoque', '38.7 linha idêntica já no arquivo: sai da origem sem duplicar nem perder', COALESCE(v_ok, false), v_state);

  -- ---------- o purge de verdade (mesma chamada do cron) ----------
  v_ret := public.fn_purge_old_stock_snapshots();
  SELECT count(*) INTO v_o1 FROM public.stock_snapshots;
  SELECT count(*) INTO v_a1 FROM public.stock_snapshots_archive;
  SELECT count(DISTINCT id) INTO v_u1 FROM (SELECT id FROM public.stock_snapshots UNION ALL SELECT id FROM public.stock_snapshots_archive) u;
  SELECT count(*) INTO v_pda1 FROM public.product_data_archive WHERE tabela = 'public.stock_snapshots';

  -- 38.1 conservação
  PERFORM pg_temp.rpt('Estoque', '38.1 conservação: origem + arquivo = total inicial, nenhuma linha perdida',
    v_o1 + v_a1 = v_o0 + v_a0 AND v_u1 = v_u0 AND v_a1 - v_a0 = v_pre AND v_o0 - v_o1 = v_pre,
    format('antes origem %s + arquivo %s; depois origem %s + arquivo %s; vencidas %s; ids distintos %s -> %s; cópia jsonb genérica (product_data_archive) +%s',
           v_o0, v_a0, v_o1, v_a1, v_pre, v_u0, v_u1, v_pda1 - v_pda0));

  -- 38.2 conteúdo idêntico
  SELECT md5(string_agg(h, ',' ORDER BY id)) INTO v_hpre FROM _pre;
  SELECT md5(string_agg(md5((to_jsonb(a) - 'archived_at')::text), ',' ORDER BY a.id)) INTO v_harq
    FROM public.stock_snapshots_archive a WHERE a.id IN (SELECT id FROM _pre);
  SELECT count(*) INTO v_restam FROM public.stock_snapshots s WHERE s.id IN (SELECT id FROM _pre) OR s.captured_at < v_cut;
  PERFORM pg_temp.rpt('Estoque', '38.2 linhas movidas idênticas e nenhuma vencida ficou na origem',
    v_hpre = v_harq AND v_restam = 0,
    format('md5 antes %s; md5 no arquivo %s; vencidas que restaram na origem: %s', v_hpre, v_harq, v_restam));

  -- 38.3 retorno
  v_ok := v_ret ?& ARRAY['status','cutoff','retention_days_efetivo','batch','arquivados','deletados','parcial','ts']
          AND v_ret->>'status' = 'ok'
          AND (v_ret->>'arquivados')::bigint = v_pre AND (v_ret->>'deletados')::bigint = v_pre
          AND (v_ret->>'retention_days_efetivo')::int = 60 AND (v_ret->>'batch')::int = 500000;
  PERFORM pg_temp.rpt('Estoque', '38.3 retorno jsonb mantém as chaves antigas e traz as novas', v_ok, v_ret::text);

  -- 38.4 idempotência e piso de 31 dias
  v_ret2 := public.fn_purge_old_stock_snapshots();
  SELECT count(*) INTO v_antes FROM public.stock_snapshots WHERE captured_at >= now() - interval '31 days';
  PERFORM public.fn_purge_old_stock_snapshots(1);   -- pede 1 dia; o piso de 31 dias vale
  SELECT count(*) INTO v_depois FROM public.stock_snapshots WHERE captured_at >= now() - interval '31 days';
  SELECT count(DISTINCT id) INTO v_u1 FROM (SELECT id FROM public.stock_snapshots UNION ALL SELECT id FROM public.stock_snapshots_archive) u;
  PERFORM pg_temp.rpt('Estoque', '38.4 segunda execução não move nada; piso de 31 dias protege o recente',
    (v_ret2->>'arquivados')::bigint = 0 AND v_antes = v_depois AND v_u1 = v_u0,
    format('2ª execução arquivados=%s; linhas com menos de 31 dias %s -> %s; ids distintos %s -> %s',
           v_ret2->>'arquivados', v_antes, v_depois, v_u0, v_u1));

  -- 38.5 ACL e RLS
  v_ok := NOT has_function_privilege('anon', 'public.fn_purge_old_stock_snapshots(integer,integer)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.fn_purge_old_stock_snapshots(integer,integer)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.fn_purge_old_stock_snapshots(integer,integer)', 'EXECUTE')
      AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) x
                       WHERE p.oid = 'public.fn_purge_old_stock_snapshots(integer,integer)'::regprocedure AND x.grantee = 0);
  PERFORM pg_temp.rpt('Estoque', '38.5a ACL da função: sem PUBLIC/anon/authenticated, com service_role', v_ok,
    (SELECT coalesce(proacl::text, 'NULL') FROM pg_proc WHERE oid = 'public.fn_purge_old_stock_snapshots(integer,integer)'::regprocedure));

  v_ok := (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.stock_snapshots_archive'::regclass)
      AND NOT has_table_privilege('anon', 'public.stock_snapshots_archive', 'SELECT')
      AND NOT has_table_privilege('anon', 'public.stock_snapshots_archive', 'INSERT')
      AND has_table_privilege('authenticated', 'public.stock_snapshots_archive', 'SELECT')
      AND NOT has_table_privilege('authenticated', 'public.stock_snapshots_archive', 'INSERT')
      AND NOT has_table_privilege('authenticated', 'public.stock_snapshots_archive', 'UPDATE')
      AND NOT has_table_privilege('authenticated', 'public.stock_snapshots_archive', 'DELETE')
      AND has_table_privilege('service_role', 'public.stock_snapshots_archive', 'SELECT')
      AND NOT has_table_privilege('service_role', 'public.stock_snapshots_archive', 'DELETE')
      AND NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants
                       WHERE table_schema = 'public' AND table_name = 'stock_snapshots_archive' AND grantee = 'PUBLIC')
      AND (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stock_snapshots_archive') >= 1
      AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stock_snapshots_archive'
                       AND ('anon' = ANY (roles) OR 'public' = ANY (roles)));
  PERFORM pg_temp.rpt('Estoque', '38.5b ACL/RLS da tabela de arquivo: RLS ligada, sem anon, authenticated só SELECT', v_ok,
    (SELECT string_agg(policyname || ':' || array_to_string(roles, ','), '; ') FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'stock_snapshots_archive'));

  -- como papel: anon é recusado; authenticated sem admin enxerga 0 linhas
  v_state := '';
  BEGIN
    EXECUTE 'SET LOCAL ROLE anon';
    PERFORM count(*) FROM public.stock_snapshots_archive;
    v_state := 'anon leu (deveria negar)';
  EXCEPTION WHEN insufficient_privilege THEN v_state := 'anon: permission denied';
            WHEN OTHERS THEN v_state := 'anon: erro ' || SQLSTATE;
  END;
  RESET ROLE;
  BEGIN
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claims', '{}', true);
    SELECT count(*) INTO v_n FROM public.stock_snapshots_archive;
    v_state := v_state || '; authenticated sem admin vê ' || v_n || ' linhas';
  EXCEPTION WHEN OTHERS THEN v_state := v_state || '; authenticated: erro ' || SQLSTATE; v_n := -1;
  END;
  RESET ROLE;
  PERFORM pg_temp.rpt('Estoque', '38.5c como papel: anon negado; authenticated sem admin vê 0 linhas',
    v_state LIKE 'anon: permission denied%' AND v_n = 0, v_state);

  -- 38.8 cron
  SELECT command INTO v_cron FROM cron.job WHERE command LIKE '%fn_purge_old_stock_snapshots%' LIMIT 1;
  IF v_cron IS NULL THEN
    PERFORM pg_temp.skip('Estoque', '38.8 cron segue chamando fn_purge_old_stock_snapshots', 'a cópia não tem o job');
  ELSE
    PERFORM pg_temp.rpt('Estoque', '38.8 cron segue chamando fn_purge_old_stock_snapshots', true, left(v_cron, 120));
  END IF;
EXCEPTION WHEN OTHERS THEN
  PERFORM pg_temp.erro('Estoque', '38.x purge de stock_snapshots', SQLERRM);
END
$teste$;
\ir _fim.sql
ROLLBACK;
