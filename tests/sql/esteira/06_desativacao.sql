-- Cenário 6: desativação. A esteira não desativa produto sozinha; o único caminho é um pedido
--            (product_deactivation_requests) que uma PESSOA aprova.
--   6.1 (por fornecedor) o fornecedor passa a dizer "inativo" e depois deixa de mandar o produto
--       (fn_bronze_mark_absent): a esteira roda e o produto continua ativo, sem pedido aprovado por robô.
--   6.2 o cron fantasmas-deactivate-guard cria pedido pendente em vez de desativar (PR #4669).
--   6.3 aprovar pedido sem pessoa autenticada é recusado pelo banco (PR #4669).
-- 6.2 e 6.3 só fazem sentido com a #4669; sem o gatilho trg_pdr_exige_aprovador_humano marcam SKIP.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; v_sid uuid; v_ativo boolean; v_inativas int;
  v_ajuste jsonb; v_ped0 bigint; v_ped1 bigint; r record; v_sql text; v_cron text; v_n int; v_req uuid; v_msg text;
BEGIN
  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_sid := pg_temp.sup(c);
      v_pai := pg_temp.clonar(c, 'g');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);
      IF v_pid IS NULL THEN
        PERFORM pg_temp.rpt(v_forn, '6.1 esteira não desativa produto', false, 'preparo falhou: produto não nasceu; ' || pg_temp.erros_esteira(v_r));
        CONTINUE;
      END IF;
      SELECT count(*) INTO v_ped0 FROM public.product_deactivation_requests WHERE product_id = v_pid;

      -- o fornecedor marca o produto como inativo, onde a carga tem esse campo
      v_ajuste := CASE c WHEN 'SOMARCAS' THEN jsonb_build_object('produto_ativo', 'nao')
                         WHEN 'ASIA' THEN jsonb_build_object('status', false)
                         ELSE '{}'::jsonb END;
      IF v_ajuste <> '{}'::jsonb THEN
        PERFORM pg_temp.reenviar(c, 'g', v_ajuste);
        v_r := pg_temp.esteira(c);
      END IF;
      -- depois some da carga seguinte (a rotina de ausentes marca o Bronze como "skipped")
      PERFORM pg_temp.nova_transacao();
      PERFORM public.fn_bronze_mark_absent(c, pg_temp.lote(c, 'carga sem este produto'));
      v_r := pg_temp.esteira(c);

      SELECT is_active INTO v_ativo FROM public.products WHERE id = v_pid;
      SELECT count(*) INTO v_inativas FROM public.product_variants WHERE product_id = v_pid AND NOT is_active;
      SELECT count(*) INTO v_ped1 FROM public.product_deactivation_requests WHERE product_id = v_pid;
      PERFORM pg_temp.rpt(v_forn, '6.1 esteira não desativa produto', v_ativo AND v_ped1 = v_ped0,
        format('produto ativo: %s; pedidos novos: %s; variantes inativas: %s', v_ativo, v_ped1 - v_ped0, v_inativas));
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '6.1 esteira não desativa produto', SQLERRM);
    END;
  END LOOP;

  -- 6.2 cron fantasmas-deactivate-guard
  BEGIN
    IF NOT pg_temp.tem_aprovacao_humana() THEN
      PERFORM pg_temp.skip('todos', '6.2 cron fantasmas cria pedido em vez de desativar',
        'PR #4669 não aplicada: sem o gatilho trg_pdr_exige_aprovador_humano (o cron ainda faz UPDATE direto)');
      PERFORM pg_temp.skip('todos', '6.3 aprovar sem pessoa é recusado', 'PR #4669 não aplicada');
    ELSE
      v_pai := pg_temp.clonar('XBZ', 'h');
      PERFORM pg_temp.esteira('XBZ');
      v_pid := pg_temp.prod('XBZ', v_pai);
      -- produto "fantasma" do tipo que o cron trata: campo "active" travado
      PERFORM pg_temp.nova_transacao();
      PERFORM set_config('app.write_source', 'pipeline', true);
      UPDATE public.products SET locked_fields = array_append(COALESCE(locked_fields, '{}'), 'active') WHERE id = v_pid;
      PERFORM pg_temp.nova_transacao();
      SELECT command INTO v_cron FROM cron.job WHERE jobname = 'fantasmas-deactivate-guard';
      v_sql := substring(v_cron FROM '\$sql\$(.*)\$sql\$');
      IF v_sql IS NULL THEN RAISE EXCEPTION 'não achei o corpo SQL do cron fantasmas-deactivate-guard'; END IF;
      EXECUTE v_sql;
      SELECT is_active INTO v_ativo FROM public.products WHERE id = v_pid;
      SELECT count(*) INTO v_n FROM public.product_deactivation_requests WHERE product_id = v_pid AND status = 'pending';
      PERFORM pg_temp.rpt('todos', '6.2 cron fantasmas cria pedido em vez de desativar', v_ativo AND v_n = 1,
        format('produto ativo: %s; pedidos pendentes criados: %s', v_ativo, v_n));

      -- 6.3 aprovação por quem não é pessoa autenticada (cron, service_role, SQL direto)
      SELECT id INTO v_req FROM public.product_deactivation_requests WHERE product_id = v_pid AND status = 'pending' LIMIT 1;
      IF v_req IS NULL THEN
        PERFORM pg_temp.rpt('todos', '6.3 aprovar sem pessoa é recusado', false, 'não havia pedido pendente para testar');
      ELSE
        v_msg := NULL;
        BEGIN
          UPDATE public.product_deactivation_requests SET status = 'approved' WHERE id = v_req;
        EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM;
        END;
        PERFORM pg_temp.rpt('todos', '6.3 aprovar sem pessoa é recusado',
          v_msg IS NOT NULL AND (SELECT status FROM public.product_deactivation_requests WHERE id = v_req) = 'pending',
          COALESCE('recusado: ' || left(v_msg, 100), 'o UPDATE para approved passou sem pessoa'));
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.erro('todos', '6.2/6.3 pedido de desativação', SQLERRM);
  END;
END
$teste$;
\ir _fim.sql
ROLLBACK;
