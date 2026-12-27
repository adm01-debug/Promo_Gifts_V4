-- Cenário 9: trilha de edição humana de produto (public.product_edit_audit, migration 20261209170000, PR F3.2).
-- Pessoa logada (auth.uid()) edita: grava a auditoria e trava. Rotina com origem automática (pipeline): nem grava nem trava.
-- Escrita sem pessoa e sem origem: não trava, vai para a auditoria como 'origem_desconhecida'. A trilha é só de inserção
-- e só admin lê. Sem a migration o teste marca SKIP.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_pid uuid; v_admin uuid; v_vend uuid; v_trava text[]; v_n int; v_n2 int; v_ok boolean; v_det text;
  v_nome text; v_preco numeric; v_old jsonb; v_cls text; v_user uuid; v_criou boolean; v_base int; v_pares int;
  v_lidas_admin int; v_lidas_vend int; v_msg text; v_rows int;
BEGIN
  IF to_regclass('public.product_edit_audit') IS NULL THEN
    PERFORM pg_temp.skip('todos', '9 trilha de edição humana', 'depende da migration 20261209170000 (tabela product_edit_audit não existe)');
    RETURN;
  END IF;

  SELECT user_id INTO v_admin FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1;
  SELECT user_id INTO v_vend  FROM public.user_roles ur WHERE role = 'vendedor'
     AND NOT EXISTS (SELECT 1 FROM public.user_roles x WHERE x.user_id = ur.user_id AND x.role IN ('admin', 'dev')) ORDER BY user_id LIMIT 1;
  -- produto qualquer, ativo, sem trava
  SELECT id, name, sale_price INTO v_pid, v_nome, v_preco FROM public.products
   WHERE is_active AND NOT is_deleted AND COALESCE(cardinality(locked_fields), 0) = 0 AND sale_price IS NOT NULL ORDER BY id LIMIT 1;
  IF v_pid IS NULL OR v_admin IS NULL OR v_vend IS NULL THEN
    PERFORM pg_temp.erro('todos', '9 preparo', format('produto %s, admin %s, vendedor %s', v_pid, v_admin, v_vend));
    RETURN;
  END IF;

  -- 9.0 linha de base: toda trava existente na migration entrou na trilha como 'baseline'
  --     (medido ANTES de qualquer edição do teste; products.locked_fields já reflete a 20261209160000)
  SELECT count(*) INTO v_base FROM public.product_edit_audit WHERE classe = 'baseline';
  SELECT count(*) INTO v_pares FROM (SELECT DISTINCT p.id, f FROM public.products p, unnest(p.locked_fields) f) x;
  PERFORM pg_temp.rpt('todos', '9.0 linha de base cobre as travas existentes', v_base = v_pares,
    format('baseline %s, pares (produto, campo) com trava %s', v_base, v_pares));

  -- 9.1 pessoa logada (admin simulado) edita nome e preço: trava + auditoria
  BEGIN
    PERFORM pg_temp.nova_transacao();
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    UPDATE public.products SET name = v_nome || ' (editado)', sale_price = v_preco + 1 WHERE id = v_pid;
    SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
    SELECT count(*) INTO v_n FROM public.product_edit_audit
     WHERE product_id = v_pid AND classe = 'humana' AND user_id = v_admin AND criou_trava AND campo IN ('name', 'sale_price');
    SELECT valor_antigo, valor_novo INTO v_old, v_cls FROM (
      SELECT valor_antigo, valor_novo::text AS valor_novo FROM public.product_edit_audit WHERE product_id = v_pid AND campo = 'name' AND classe = 'humana') z;
    PERFORM pg_temp.rpt('todos', '9.1 edição de pessoa trava e grava a trilha',
      v_trava @> ARRAY['name', 'sale_price'] AND v_n = 2 AND v_old = to_jsonb(v_nome) AND v_cls = to_jsonb(v_nome || ' (editado)')::text,
      format('travas %s; linhas humana/admin/criou_trava %s (esperado 2); valor antigo %s', array_to_string(v_trava, ','), v_n, left(v_old::text, 40)));
    -- 9.1b editar de novo campo já travado: trilha ganha linha (criou_trava = false), trava não duplica
    UPDATE public.products SET name = v_nome || ' (editado 2)' WHERE id = v_pid;
    SELECT count(*) INTO v_n FROM public.product_edit_audit WHERE product_id = v_pid AND campo = 'name' AND classe = 'humana';
    SELECT count(*) INTO v_n2 FROM unnest((SELECT locked_fields FROM public.products WHERE id = v_pid)) f WHERE f = 'name';
    PERFORM pg_temp.rpt('todos', '9.1b segunda edição do campo travado também entra na trilha', v_n = 2 AND v_n2 = 1,
      format('linhas de name %s (esperado 2); name nas travas %s vezes (esperado 1)', v_n, v_n2));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '9.1 edição de pessoa', SQLERRM); END;

  -- 9.2 rotina com origem automática (pipeline), com ou sem pessoa logada: nem grava nem trava
  BEGIN
    PERFORM pg_temp.nova_transacao();
    UPDATE public.products SET locked_fields = '{}' WHERE id = v_pid;   -- zera (origem '' e sem pessoa: não trava mais)
    SELECT count(*) INTO v_n FROM public.product_edit_audit WHERE product_id = v_pid;
    PERFORM set_config('app.write_source', 'pipeline', true);
    UPDATE public.products SET cost_price = COALESCE(cost_price, 0) + 1, stock_quantity = COALESCE(stock_quantity, 0) + 1 WHERE id = v_pid;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    UPDATE public.products SET cost_price = COALESCE(cost_price, 0) + 1 WHERE id = v_pid;
    SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
    SELECT count(*) INTO v_n2 FROM public.product_edit_audit WHERE product_id = v_pid;
    PERFORM pg_temp.rpt('todos', '9.2 origem pipeline não trava e não grava trilha',
      COALESCE(cardinality(v_trava), 0) = 0 AND v_n2 = v_n,
      format('travas %s; linhas da trilha antes %s, depois %s', COALESCE(array_to_string(v_trava, ','), 'nenhuma'), v_n, v_n2));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '9.2 origem pipeline', SQLERRM); END;

  -- 9.3 UPDATE sem pessoa e sem origem: não trava; vai para a trilha como origem_desconhecida
  BEGIN
    PERFORM pg_temp.nova_transacao();
    SELECT count(*) INTO v_n FROM public.product_edit_audit WHERE product_id = v_pid;
    UPDATE public.products SET name = v_nome || ' (sem usuario)' WHERE id = v_pid;
    SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
    SELECT classe, user_id, criou_trava INTO v_cls, v_user, v_criou FROM public.product_edit_audit
     WHERE product_id = v_pid AND campo = 'name' ORDER BY id DESC LIMIT 1;
    SELECT count(*) INTO v_n2 FROM public.product_edit_audit WHERE product_id = v_pid;
    PERFORM pg_temp.rpt('todos', '9.3 sem usuário e sem origem: não trava, aparece como origem_desconhecida',
      COALESCE(cardinality(v_trava), 0) = 0 AND v_cls = 'origem_desconhecida' AND v_user IS NULL AND NOT v_criou AND v_n2 = v_n + 1,
      format('travas %s; classe %s; user %s; linhas %s -> %s', COALESCE(array_to_string(v_trava, ','), 'nenhuma'), v_cls, v_user, v_n, v_n2));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '9.3 sem usuário e sem origem', SQLERRM); END;

  -- 9.4 a trilha é só de inserção: UPDATE, DELETE e TRUNCATE são recusados
  BEGIN
    v_msg := '';
    BEGIN UPDATE public.product_edit_audit SET campo = 'x' WHERE product_id = v_pid; v_msg := v_msg || 'UPDATE passou; ';
    EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN DELETE FROM public.product_edit_audit WHERE product_id = v_pid; v_msg := v_msg || 'DELETE passou; ';
    EXCEPTION WHEN OTHERS THEN NULL; END;
    BEGIN TRUNCATE public.product_edit_audit; v_msg := v_msg || 'TRUNCATE passou; ';
    EXCEPTION WHEN OTHERS THEN NULL; END;
    SELECT count(*) INTO v_n FROM public.product_edit_audit WHERE product_id = v_pid;
    PERFORM pg_temp.rpt('todos', '9.4 trilha só de inserção (UPDATE/DELETE/TRUNCATE recusados)', v_msg = '' AND v_n > 0,
      COALESCE(NULLIF(v_msg, ''), format('os três recusados; %s linhas do produto intactas', v_n)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '9.4 trilha só de inserção', SQLERRM); END;

  -- 9.5 RLS: admin lê; vendedor não vê linha; anon não lê; authenticated não escreve direto
  BEGIN
    v_lidas_admin := NULL; v_lidas_vend := NULL; v_msg := '';
    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    SELECT count(*) INTO v_lidas_admin FROM public.product_edit_audit WHERE product_id = v_pid;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_vend, 'role', 'authenticated')::text, true);
    SELECT count(*) INTO v_lidas_vend FROM public.product_edit_audit WHERE product_id = v_pid;
    BEGIN INSERT INTO public.product_edit_audit (product_id, campo, classe) VALUES (v_pid, 'name', 'humana'); v_msg := v_msg || 'authenticated inseriu; ';
    EXCEPTION WHEN OTHERS THEN NULL; END;
    SET LOCAL ROLE anon;
    BEGIN PERFORM 1 FROM public.product_edit_audit LIMIT 1; v_msg := v_msg || 'anon leu; ';
    EXCEPTION WHEN OTHERS THEN NULL; END;
    RESET ROLE;
    PERFORM pg_temp.rpt('todos', '9.5 RLS: só admin lê; ninguém escreve direto',
      v_lidas_admin > 0 AND v_lidas_vend = 0 AND v_msg = '',
      format('admin leu %s linhas, vendedor %s; %s', v_lidas_admin, v_lidas_vend, COALESCE(NULLIF(v_msg, ''), 'insert direto e leitura anon recusados')));
  EXCEPTION WHEN OTHERS THEN RESET ROLE; PERFORM pg_temp.erro('todos', '9.5 RLS', SQLERRM); END;

  -- 9.6 caminho real da tela: papel authenticated com a sessão do admin atualiza o produto (o gatilho grava mesmo sem INSERT na trilha)
  BEGIN
    PERFORM pg_temp.nova_transacao();
    UPDATE public.products SET locked_fields = '{}' WHERE id = v_pid;
    SELECT count(*) INTO v_n FROM public.product_edit_audit WHERE product_id = v_pid AND classe = 'humana';
    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    UPDATE public.products SET short_description = COALESCE(short_description, '') || ' [tela]' WHERE id = v_pid;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RESET ROLE;
    SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
    SELECT count(*) INTO v_n2 FROM public.product_edit_audit WHERE product_id = v_pid AND classe = 'humana';
    PERFORM pg_temp.rpt('todos', '9.6 papel authenticated (tela do admin) grava trava e trilha',
      v_rows = 1 AND v_trava @> ARRAY['short_description'] AND v_n2 = v_n + 1,
      format('linhas atualizadas %s; travas %s; trilha humana %s -> %s', v_rows, COALESCE(array_to_string(v_trava, ','), 'nenhuma'), v_n, v_n2));
  EXCEPTION WHEN OTHERS THEN RESET ROLE; PERFORM pg_temp.erro('todos', '9.6 papel authenticated', SQLERRM); END;
END
$teste$;
\ir _fim.sql
ROLLBACK;
