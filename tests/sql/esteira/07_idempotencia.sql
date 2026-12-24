-- Cenário 7: idempotência. Promover duas vezes dá o mesmo resultado, sem duplicar nada.
--   7.1 rodar a esteira de novo sem nada pendente não muda o Ouro nem cria linhas.
--   7.2 reabrir o Bronze (status volta a "pending", como se a carga tivesse chegado de novo) e rodar a esteira
--       reproduz o mesmo Ouro, sem produto, variante, fonte de custo ou imagem duplicados.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; v_sid uuid; v_refs text[];
  v_a jsonb; v_b jsonb; v_c jsonb; v_dif text; v_n0 text; v_n1 text;
  v_cont text := $q$ SELECT concat_ws('/',
        (SELECT count(*) FROM public.products WHERE supplier_id = %L AND supplier_reference = %L),
        (SELECT count(*) FROM public.product_variants pv JOIN public.products p ON p.id = pv.product_id WHERE p.supplier_id = %L AND p.supplier_reference = %L),
        (SELECT count(*) FROM public.variant_supplier_sources s JOIN public.product_variants pv ON pv.id = s.variant_id JOIN public.products p ON p.id = pv.product_id WHERE p.supplier_id = %L AND p.supplier_reference = %L),
        (SELECT count(*) FROM public.product_images i JOIN public.products p ON p.id = i.product_id WHERE p.supplier_id = %L AND p.supplier_reference = %L),
        (SELECT count(*) FROM public.product_category_assignments a JOIN public.products p ON p.id = a.product_id WHERE p.supplier_id = %L AND p.supplier_reference = %L),
        (SELECT count(*) FROM public.produtos_padronizacao WHERE supplier_id = %L AND supplier_reference = %L)) $q$;
BEGIN
  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_sid := pg_temp.sup(c);
      v_pai := pg_temp.clonar(c, 'i');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);
      IF v_pid IS NULL THEN
        PERFORM pg_temp.rpt(v_forn, '7 idempotência', false, 'preparo falhou: produto não nasceu; ' || pg_temp.erros_esteira(v_r));
        CONTINUE;
      END IF;
      SELECT array_agg(ref) INTO v_refs FROM _fam WHERE code = c AND tag = 'i';
      v_a := pg_temp.retrato(v_pid);
      EXECUTE format(v_cont, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai) INTO v_n0;

      -- 7.1 segunda rodada sem nada novo
      v_r := pg_temp.esteira(c);
      v_b := pg_temp.retrato(v_pid);
      EXECUTE format(v_cont, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai) INTO v_n1;
      v_dif := pg_temp.difere(v_a, v_b);
      PERFORM pg_temp.rpt(v_forn, '7.1 segunda rodada não muda nada', v_dif = '' AND v_n0 = v_n1,
        CASE WHEN v_dif <> '' THEN v_dif WHEN v_n0 <> v_n1 THEN format('contagens (produto/variantes/fontes/imagens/PCA/Prata) %s -> %s', v_n0, v_n1)
             ELSE 'contagens ' || v_n1 END);

      -- 7.2 Bronze reaberto: tudo volta a "pending" e a esteira promove outra vez
      SET LOCAL session_replication_role = replica;
      UPDATE public.supplier_products_raw SET status = 'pending'
       WHERE supplier_id = v_sid AND supplier_reference = ANY (v_refs);
      SET LOCAL session_replication_role = origin;
      v_r := pg_temp.esteira(c);
      v_c := pg_temp.retrato(v_pid);
      EXECUTE format(v_cont, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai, v_sid, v_pai) INTO v_n1;
      v_dif := pg_temp.difere(v_a, v_c);
      PERFORM pg_temp.rpt(v_forn, '7.2 Bronze reaberto reproduz o mesmo Ouro', v_dif = '' AND v_n0 = v_n1,
        CASE WHEN v_dif <> '' THEN v_dif WHEN v_n0 <> v_n1 THEN format('contagens %s -> %s', v_n0, v_n1)
             ELSE 'mesmo Ouro, contagens ' || v_n1 END);
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '7 idempotência', SQLERRM);
    END;
  END LOOP;
END
$teste$;
\ir _fim.sql
ROLLBACK;
