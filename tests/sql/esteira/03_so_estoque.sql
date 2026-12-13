-- Cenário 3: o fornecedor muda SÓ o estoque (nada mais): o estoque chega ao Ouro,
--            e a sincronização não cria trava de edição manual no produto.
-- Cada fornecedor usa o caminho de estoque que existe de verdade:
--   XBZ  -> stock_data.Quantity (Bronze, desde a Medallion 0.2 / 20261220100000) + fn_xbz_stock_fast_sync_v3 (cron xbz-stock-sync)
--   Spot -> stock_data.Quantity (upsert_supplier_stock_raw) + fn_spot_stock_fast_sync (cron spot-stock-fast-sync)
--   Asia -> qtd_estoque das variações na linha da API + fn_process_asia_stock_pending (cron asia-stock-sync)
--   Só Marcas -> "estoque" na linha bruta, pela promoção normal (medallion-promote-tick)
-- Depois de cada caminho a esteira normal roda também (como o cron faz a cada 30 minutos).
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; v_sid uuid;
  v_antes bigint; v_depois bigint; v_esperado bigint; v_ajuste jsonb; v_st jsonb; v_trava text[];
  r record; v_i int; v_raw jsonb;
BEGIN
  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_sid := pg_temp.sup(c);
      v_pai := pg_temp.clonar(c, 'c');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);
      IF v_pid IS NULL THEN
        PERFORM pg_temp.rpt(v_forn, '3 só estoque', false, 'preparo falhou: produto não nasceu; ' || pg_temp.erros_esteira(v_r));
        CONTINUE;
      END IF;
      v_antes := pg_temp.estoque_ouro(v_pid);

      -- 3.a monta a mudança: só estoque, 1000 + posição da variante
      v_i := 0; v_esperado := 0;
      FOR r IN SELECT * FROM _fam WHERE code = c AND tag = 'c' ORDER BY ref LOOP
        v_i := v_i + 1; v_raw := r.raw; v_st := r.stock;
        IF c = 'XBZ' THEN
          v_st := COALESCE(v_st, '{}'::jsonb) || jsonb_build_object('Quantity', 1000 + v_i);
          v_esperado := v_esperado + 1000 + v_i;
        ELSIF c = 'STRICKER' THEN
          v_st := COALESCE(v_st, '{}'::jsonb) || jsonb_build_object('Quantity', 1000 + v_i);
          v_esperado := v_esperado + 1000 + v_i;
        ELSIF c = 'SOMARCAS' THEN
          v_raw := v_raw || jsonb_build_object('estoque', 1000 + v_i);
          v_esperado := v_esperado + 1000 + v_i;
        ELSIF c = 'ASIA' THEN
          v_raw := jsonb_set(v_raw, '{variacoes}',
                     (SELECT jsonb_agg(v || jsonb_build_object('qtd_estoque', 1000 + n) ORDER BY n)
                        FROM jsonb_array_elements(v_raw -> 'variacoes') WITH ORDINALITY e(v, n)));
          v_esperado := v_esperado + (SELECT sum(1000 + n) FROM jsonb_array_elements(v_raw -> 'variacoes') WITH ORDINALITY e(v, n));
        END IF;
        -- manda pelo caminho real de ingestão
        PERFORM pg_temp.enviar(c, r.ref, v_raw, v_st, pg_temp.lote(c, 'estoque'));
        UPDATE _fam SET raw = v_raw, stock = v_st WHERE code = c AND tag = 'c' AND ref = r.ref;
      END LOOP;

      -- 3.b caminho de estoque do fornecedor e a esteira normal
      PERFORM pg_temp.nova_transacao();   -- o cron de estoque roda em transação própria, sem a marca da esteira
      IF c = 'XBZ' THEN PERFORM public.fn_xbz_stock_fast_sync_v3(v_sid);
      ELSIF c = 'STRICKER' THEN PERFORM public.fn_spot_stock_fast_sync();
      ELSIF c = 'ASIA' THEN PERFORM public.fn_process_asia_stock_pending(500);
      END IF;
      v_r := pg_temp.esteira(c);
      v_depois := pg_temp.estoque_ouro(v_pid);

      PERFORM pg_temp.rpt(v_forn, '3.1 estoque novo chega às variantes do Ouro', v_depois = v_esperado,
        format('antes %s, esperado %s, no Ouro %s', v_antes, v_esperado, v_depois));

      -- 3.2 a sincronização de estoque não pode travar o campo como se uma pessoa tivesse editado
      SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
      PERFORM pg_temp.rpt(v_forn, '3.2 estoque sem trava falsa', COALESCE(array_length(v_trava, 1), 0) = 0,
        CASE WHEN COALESCE(array_length(v_trava, 1), 0) = 0 THEN 'sem trava' ELSE 'travas: ' || array_to_string(v_trava, ',') END);

      -- 3.3 estoque que chega ANTES do cron, depois de uma mudança de cadastro, não pode apagar a pendência
      --     (o gatilho tem uma regra que devolve 'pending' para 'processed' quando o hash não muda)
      IF EXISTS (SELECT 1 FROM _fam WHERE code = c AND tag = 'c' AND stock IS NOT NULL) THEN
        v_pai := pg_temp.clonar(c, 'e');
        v_r := pg_temp.esteira(c);
        FOR r IN SELECT * FROM _fam WHERE code = c AND tag = 'e' ORDER BY ref LOOP
          PERFORM pg_temp.enviar(c, r.ref, r.raw || jsonb_build_object(pg_temp.k_desc(c), 'Descrição trocada pelo fornecedor'),
                                 NULL, pg_temp.lote(c, 'cadastro'));
        END LOOP;
        FOR r IN SELECT * FROM _fam WHERE code = c AND tag = 'e' ORDER BY ref LOOP
          PERFORM public.upsert_supplier_stock_raw(v_sid, r.ref, r.stock || jsonb_build_object('Quantity', 5), pg_temp.lote(c, 'estoque'));
        END LOOP;
        SELECT count(*) INTO v_i FROM public.supplier_products_raw
         WHERE supplier_id = v_sid AND supplier_reference IN (SELECT ref FROM _fam WHERE code = c AND tag = 'e') AND status = 'pending';
        PERFORM pg_temp.rpt(v_forn, '3.3 estoque não apaga a pendência de uma mudança de cadastro',
          v_i = (SELECT count(*) FROM _fam WHERE code = c AND tag = 'e'),
          format('%s de %s linhas continuam pendentes', v_i, (SELECT count(*) FROM _fam WHERE code = c AND tag = 'e')));
      END IF;
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '3 só estoque', SQLERRM);
    END;
  END LOOP;
END
$teste$;
\ir _fim.sql
ROLLBACK;
