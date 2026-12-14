-- 20261211013000 — Medallion 4.2b: quem não tem login deixa de ler o giro de estoque por fornecedor
--
-- Das 4 "MVs" do 4.2b (em public são views sobre analytics.*), só public.mv_stock_velocity ainda
-- dava SELECT a `anon` em produção (13/12, só leitura). Ela expõe estoque, preço e baixa diária por
-- fornecedor e variante: dado interno, que quem não tem login não deve ver (regra do item 7 do
-- doc 23, decidida em 10/12). mv_product_cards, mv_product_compositions e mv_product_intelligence
-- já não dão SELECT a `anon`.
--
-- O 4.2b NÃO tira nada de `authenticated`: o site logado lê mv_stock_velocity e
-- mv_product_intelligence direto (useStockVelocityPrefetch, useStockHistory,
-- useProductIntelligenceBadges, stockFetcher). Também não mexe em v_suppliers_public: o teste
-- tests/sql/anon-codigo-fornecedor exige que `anon` continue lendo essa view.
--
-- Lista provada de chamadores de mv_stock_velocity como `anon` (13/12): nenhum.
--   - páginas sem login (public-routes.tsx: /revista-publica, /r/:code, /aprovar, /magazine/print)
--     só tocam magazine_reader_state;
--   - nenhuma view ou função que `anon` pode usar depende dela (as dependentes não dão SELECT a anon;
--     fn_product_market_intelligence, SECURITY INVOKER, não tem EXECUTE para anon);
--   - nenhum outro repositório lê mv_stock_velocity (o Brindes Sicoob lê o catálogo com service_role).
-- Não mexe em dado nem no corpo da view. Idempotente.

REVOKE SELECT ON public.mv_stock_velocity FROM anon;

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.mv_stock_velocity', 'SELECT') THEN
    RAISE EXCEPTION '4.2b: anon ainda lê mv_stock_velocity (grant via PUBLIC?)';
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.mv_stock_velocity', 'SELECT') THEN
    RAISE EXCEPTION '4.2b: authenticated perdeu acesso; o site logado quebraria';
  END IF;
END
$$;
