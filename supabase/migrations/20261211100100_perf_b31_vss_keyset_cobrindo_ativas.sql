-- transaction: none
-- (CREATE INDEX CONCURRENTLY não roda dentro de transação. O opt-out exige a linha de
--  aprovação com o nome do dono, adicionada no momento da aplicação, nunca antes.)
-- Rollback: supabase/rollbacks/20261211100100_rollback.sql
-- Bloco 3.1 item 4 (Medallion v3.3): variant_supplier_sources, ~730-760 ms por página
-- (produção, 13/12: 1.695 + 279 + 282 chamadas; outras 299/300 chamadas ~45-56 ms).
--
-- Causa: mesmo painel de estoque (src/hooks/stock/stockFetcher.ts:247-255): WHERE
-- is_active = true AND id >= lo AND id < hi ORDER BY id LIMIT 1000 com 19 colunas. O índice
-- parcial existente idx_variant_supplier_sources_keyset_active (id) WHERE is_active evita o
-- sort, mas cada linha ainda exige uma página do heap (UUID aleatório): cópia local, 1.665
-- buffers por página, 1.647 lidos do disco, plano Bitmap Heap Scan + Sort.
--
-- Correção: índice parcial cobrindo (id) INCLUDE de todas as colunas lidas + organization_id
-- (filtro da policy variant_stocks_select_org) -> Index Only Scan. Medido na cópia (papel
-- authenticated): 1.665 -> 70 buffers; 26,1 ms (cache frio) -> 1,3 ms. Tamanho 2,7 MB.
-- Escrita: os UPDATEs da tabela já são quase todos não-HOT (cópia: 125 de 177.671), então o
-- custo extra é só manter mais um índice pequeno.
-- O índice keyset_active antigo NÃO é removido (regra: nunca dropar índice).
SET lock_timeout = '5min';
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_vss_keyset_cover_active
  ON public.variant_supplier_sources (id)
  INCLUDE (variant_id, supplier_id, supplier_sku, quantity,
           next_quantity_1, next_date_1, next_quantity_2, next_date_2, next_quantity_3, next_date_3,
           next_quantity_4, next_date_4, next_quantity_5, next_date_5, next_quantity_6, next_date_6,
           is_active, updated_at, organization_id)
  WHERE is_active = true;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('public.idx_vss_keyset_cover_active') AND indisvalid) THEN
    RAISE EXCEPTION 'idx_vss_keyset_cover_active ausente ou INVÁLIDO após CREATE INDEX CONCURRENTLY — rode o rollback (DROP INDEX CONCURRENTLY) e reaplique';
  END IF;
END $$;
