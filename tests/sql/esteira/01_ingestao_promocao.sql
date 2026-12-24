-- Cenário 1: produto NOVO no Bronze -> padronização -> promoção -> produto no Ouro
--            com categoria, preço, variantes e imagem coerentes (XBZ, Spot, Asia, Só Marcas).
-- A linha bruta é copiada de um produto saudável do próprio fornecedor (outro código, outro nome)
-- e entra pela função real de ingestão; a esteira roda como o cron medallion-promote-tick.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; p record; v_esp int; v_preco numeric; v_n int; v_ruim text;
BEGIN
  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_pai := pg_temp.clonar(c, 'a');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);

      -- 1.1 chegou ao Ouro
      PERFORM pg_temp.rpt(v_forn, '1.1 produto novo chega ao Ouro', v_pid IS NOT NULL,
        CASE WHEN v_pid IS NULL THEN 'produto ' || v_pai || ' não nasceu; ' || pg_temp.erros_esteira(v_r) ELSE v_pai END);
      CONTINUE WHEN v_pid IS NULL;

      SELECT pr.id, pr.is_active, pr.cost_price, pr.sale_price, pr.category_id, pr.primary_image_url, pr.padronizacao_id,
             pr.locked_fields, c1.name AS cat_nome, c1.is_active AS cat_ativa, c1.deleted_at AS cat_apagada
        INTO p
        FROM public.products pr LEFT JOIN public.categories c1 ON c1.id = pr.category_id WHERE pr.id = v_pid;

      -- 1.2 categoria: existe, está ativa, não é "Outros" e a principal da PCA é a mesma
      v_ruim := concat_ws('; ',
        CASE WHEN p.category_id IS NULL THEN 'sem categoria' END,
        CASE WHEN p.cat_nome IS NULL THEN 'categoria inexistente' END,
        CASE WHEN p.cat_ativa IS NOT TRUE OR p.cat_apagada IS NOT NULL THEN 'categoria inativa/apagada' END,
        CASE WHEN p.category_id = 'c0000000-0000-0000-0000-000000000000' THEN 'caiu em "Outros"' END,
        CASE WHEN (SELECT count(*) FROM public.product_category_assignments a
                   WHERE a.product_id = v_pid AND a.is_primary AND a.category_id = p.category_id) <> 1
             THEN 'principal da PCA diferente de category_id' END);
      PERFORM pg_temp.rpt(v_forn, '1.2 categoria coerente', v_ruim = '', COALESCE(NULLIF(v_ruim, ''), p.cat_nome));

      -- 1.3 preço: custo do produto = preço do fornecedor; preço de venda e fonte de custo por variante > 0
      SELECT min(NULLIF(regexp_replace(f.raw ->> pg_temp.k_preco(c), ',', '.'), '')::numeric) INTO v_preco
        FROM _fam f WHERE f.code = c AND f.tag = 'a';
      v_ruim := concat_ws('; ',
        CASE WHEN COALESCE(p.cost_price, 0) <= 0 THEN 'custo do produto vazio' END,
        CASE WHEN p.cost_price > 0 AND v_preco IS NOT NULL AND abs(p.cost_price - v_preco) > 0.005
             THEN format('custo %s diferente do fornecedor %s', p.cost_price, v_preco) END,
        CASE WHEN COALESCE(p.sale_price, 0) <= 0 THEN 'preço de venda vazio' END,
        CASE WHEN EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_pid
                          AND NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources s
                                          WHERE s.variant_id = pv.id AND s.cost_price > 0))
             THEN 'variante sem custo do fornecedor' END);
      PERFORM pg_temp.rpt(v_forn, '1.3 preço coerente', v_ruim = '',
        COALESCE(NULLIF(v_ruim, ''), format('custo %s, venda %s', p.cost_price, p.sale_price)));

      -- 1.4 variantes: tantas quantas a carga trouxe, cada uma com sua fonte de custo
      v_esp := CASE WHEN c = 'ASIA'
                    THEN (SELECT jsonb_array_length(f.raw -> 'variacoes') FROM _fam f WHERE f.code = c AND f.tag = 'a' LIMIT 1)
                    ELSE (SELECT count(*) FROM _fam f WHERE f.code = c AND f.tag = 'a') END;
      SELECT count(*) INTO v_n FROM public.product_variants pv WHERE pv.product_id = v_pid;
      PERFORM pg_temp.rpt(v_forn, '1.4 variantes completas', v_n = v_esp AND v_n > 0,
        format('Ouro %s, carga trouxe %s', v_n, v_esp));

      -- 1.5 imagem
      PERFORM pg_temp.rpt(v_forn, '1.5 imagem principal', COALESCE(p.primary_image_url, '') ~ '^https?://',
        COALESCE(left(p.primary_image_url, 80), 'sem imagem'));

      -- 1.6 linhagem: o produto aponta para a Prata, e a Prata aponta de volta
      PERFORM pg_temp.rpt(v_forn, '1.6 linhagem Prata (padronizacao_id)',
        p.padronizacao_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.produtos_padronizacao pp
                                                   WHERE pp.id = p.padronizacao_id AND pp.product_id = v_pid AND pp.status = 'promoted'),
        CASE WHEN p.padronizacao_id IS NULL THEN 'products.padronizacao_id vazio' ELSE 'ok' END);

      -- 1.7 a esteira não cria trava de edição manual sozinha, e o Bronze fecha (processed + vínculo)
      v_ruim := concat_ws('; ',
        CASE WHEN COALESCE(array_length(p.locked_fields, 1), 0) > 0 THEN 'travas criadas pela automação: ' || array_to_string(p.locked_fields, ',') END,
        CASE WHEN EXISTS (SELECT 1 FROM public.supplier_products_raw r
                          WHERE r.supplier_id = pg_temp.sup(c) AND r.supplier_reference IN (SELECT ref FROM _fam WHERE code = c AND tag = 'a')
                            AND (r.status <> 'processed' OR r.product_id IS DISTINCT FROM v_pid OR r.variant_id IS NULL))
             AND c <> 'ASIA' THEN 'Bronze sem fechar (status/vínculo)' END);
      PERFORM pg_temp.rpt(v_forn, '1.7 sem trava falsa e Bronze fechado', v_ruim = '', NULLIF(v_ruim, ''));
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '1 ingestão -> promoção', SQLERRM);
    END;
  END LOOP;
END
$teste$;
\ir _fim.sql
ROLLBACK;
