-- Migration: 20261204150000_fn_variant_stock_freshness
-- P0 #44 — badge de frescor de estoque usando a idade REAL da fonte.
--
-- Rollback: supabase/rollbacks/20261204150000_rollback.sql
-- (DROP FUNCTION public.fn_variant_stock_freshness(uuid[]) + DROP INDEX
--  idx_spr_variant_stock_synced; nenhum dado é tocado.)
--
-- Causa: `products.last_stock_update_at` e `product_variants.last_sync_at` são
-- gravados com `now()` por `fn_sync_variant_to_product`/`fn_recalculate_all_stock`
-- a cada execução, mesmo quando o fornecedor não entregou nada novo. Medido em
-- produção (doufsxqlfjyuvxuezpln) em 2026-12-04:
--   max(products.last_stock_update_at)        = 2026-12-04 09:51
--   max(product_variants.last_sync_at)        = 2026-12-04 08:53
--   max(supplier_products_raw.stock_synced_at) = 2026-12-02 06:52
-- Por fornecedor, o bronze está parado há meses:
--   d6718a29… 14.221 linhas — 2026-06-10
--   bcfc0d02…  3.671 linhas — 2026-06-23
--   841cd690…  1.438 linhas — 2026-06-06
--   c3345743…     40 linhas — 2026-06-06
--   d2734e23…  1.742 linhas — 2026-12-02  (único ativo)
-- Um badge baseado nos dois primeiros campos diria "atualizado hoje" sobre
-- números de junho. A verdade está em `supplier_products_raw.stock_synced_at`,
-- que é escrita quando o preço/estoque do fornecedor é de fato ingerido.
--
-- O que esta migration faz:
--   1. índice em `supplier_products_raw(variant_id)` — a tabela tem 21.053
--      linhas com variant_id e nenhum índice cobrindo a coluna; sem ele a RPC
--      abaixo varreria a tabela a cada chamada;
--   2. `public.fn_variant_stock_freshness(uuid[])` — devolve, por variante, a
--      data de sincronização de estoque mais recente no bronze.
--
-- Por que RPC e não coluna na view: `v_products_public` é DDL de 5 KB e
-- reconstruí-la para acrescentar um campo arrisca divergência bit a bit com o
-- baseline. Uma função aditiva não toca em nada existente.
--
-- Consumidor no front: src/hooks/products/useStockFreshness.ts →
-- `StockFreshnessBadge`. Rollback: supabase/rollbacks/20261204150000_rollback.sql

CREATE INDEX IF NOT EXISTS idx_spr_variant_stock_synced
  ON public.supplier_products_raw (variant_id, stock_synced_at DESC)
  WHERE variant_id IS NOT NULL AND stock_synced_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_variant_stock_freshness(p_variant_ids uuid[])
RETURNS TABLE (variant_id uuid, stock_synced_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Lê só do bronze. `stock_synced_at` nulo nunca foi sincronizado: a variante
  -- simplesmente não aparece no resultado e o front cai em "sem informação".
  SELECT s.variant_id, max(s.stock_synced_at) AS stock_synced_at
    FROM public.supplier_products_raw s
   WHERE s.variant_id = ANY (p_variant_ids)
     AND s.stock_synced_at IS NOT NULL
   GROUP BY s.variant_id;
$$;

COMMENT ON FUNCTION public.fn_variant_stock_freshness(uuid[]) IS
  'P0 #44: data da sincronização de estoque mais recente no bronze '
  '(supplier_products_raw.stock_synced_at) por variante. É a idade real da '
  'fonte — products.last_stock_update_at e product_variants.last_sync_at são '
  'carimbados com now() pelo enriquecimento e mentem sobre o fornecedor.';

-- Catálogo é público: `anon` consulta a vitrine sem sessão. A função devolve
-- apenas a data de sincronização, nenhum dado de custo.
REVOKE ALL ON FUNCTION public.fn_variant_stock_freshness(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[])
  TO anon, authenticated, service_role;
