-- Cenário 2: reenvio do MESMO dado, sem mudança: nenhuma versão nova no histórico do Bronze,
--            nenhum campo do Ouro muda, e o lote e o "visto em" avançam.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; v_antes jsonb; v_depois jsonb;
  v_sid uuid; v_refs text[]; v_hist0 bigint; v_hist1 bigint; v_ids int; v_nref int;
  v_lote0 uuid[]; v_vis0 timestamptz[]; v_avancou int; v_dif text;
BEGIN
  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_sid := pg_temp.sup(c);
      v_pai := pg_temp.clonar(c, 'b');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);
      IF v_pid IS NULL THEN
        PERFORM pg_temp.rpt(v_forn, '2 reenvio sem mudança', false, 'preparo falhou: produto não nasceu; ' || pg_temp.erros_esteira(v_r));
        CONTINUE;
      END IF;
      SELECT array_agg(ref ORDER BY ref) INTO v_refs FROM _fam WHERE code = c AND tag = 'b';
      v_nref := array_length(v_refs, 1);

      -- estado antes (carga de anteontem, já promovida)
      SELECT array_agg(r.import_batch_id ORDER BY r.supplier_reference), array_agg(r.imported_at ORDER BY r.supplier_reference)
        INTO v_lote0, v_vis0
        FROM public.supplier_products_raw r WHERE r.supplier_id = v_sid AND r.supplier_reference = ANY (v_refs);
      SELECT count(*) INTO v_hist0 FROM public.supplier_products_raw_history h
        WHERE h.supplier_id = v_sid AND h.supplier_reference = ANY (v_refs);
      v_antes := pg_temp.retrato(v_pid);

      -- reenvio igual, em lote novo, e a esteira roda de novo
      v_ids := pg_temp.reenviar(c, 'b');
      v_r := pg_temp.esteira(c);
      v_depois := pg_temp.retrato(v_pid);
      SELECT count(*) INTO v_hist1 FROM public.supplier_products_raw_history h
        WHERE h.supplier_id = v_sid AND h.supplier_reference = ANY (v_refs);

      -- 2.1 nenhuma versão nova no histórico do Bronze
      PERFORM pg_temp.rpt(v_forn, '2.1 nenhuma versão nova no histórico', v_hist1 = v_hist0,
        format('versões antes %s, depois %s', v_hist0, v_hist1));

      -- 2.2 nenhum campo do Ouro muda
      v_dif := pg_temp.difere(v_antes, v_depois);
      PERFORM pg_temp.rpt(v_forn, '2.2 Ouro idêntico', v_dif = '', COALESCE(NULLIF(v_dif, ''), 'sem diferença'));

      -- 2.3 lote e "visto em" avançam em todas as linhas reenviadas
      SELECT count(*) INTO v_avancou
        FROM (SELECT r.supplier_reference, r.import_batch_id, r.imported_at, row_number() OVER (ORDER BY r.supplier_reference) n
                FROM public.supplier_products_raw r WHERE r.supplier_id = v_sid AND r.supplier_reference = ANY (v_refs)) x
       WHERE x.import_batch_id IS DISTINCT FROM v_lote0[x.n] AND x.imported_at > v_vis0[x.n];
      PERFORM pg_temp.rpt(v_forn, '2.3 lote e "visto em" avançam', v_avancou = v_nref,
        format('%s de %s linhas com lote novo e "visto em" novo', v_avancou, v_nref));

      -- 2.4 a função de ingestão devolve o id da linha (NULL = gravação descartada em silêncio)
      IF c <> 'ASIA' THEN
        PERFORM pg_temp.rpt(v_forn, '2.4 reenvio devolve o id da linha', v_ids = v_nref,
          format('%s de %s reenvios devolveram id', v_ids, v_nref));
      END IF;
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '2 reenvio sem mudança', SQLERRM);
    END;
  END LOOP;
END
$teste$;
\ir _fim.sql
ROLLBACK;
