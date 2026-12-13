-- transaction: none
-- (CREATE INDEX CONCURRENTLY não roda dentro de transação. O opt-out exige a linha de
--  aprovação com o nome do dono, adicionada no momento da aplicação, nunca antes.)
-- Rollback: supabase/rollbacks/20261211100300_rollback.sql
-- Bloco 3.1 item 3 (Medallion v3.3): fn_get_product_intelligence_all(), 79 ms x 49.830
-- chamadas (produção, 13/12).
--
-- Causa: a função (SQL, SECURITY DEFINER) faz JOIN de mv_product_intelligence (~8 mil linhas)
-- com products só para filtrar is_active = true AND (is_deleted IS NOT TRUE OR is_deleted IS
-- NULL). products tem 186 colunas e 280 MB: o filtro vira Seq Scan de 4.418 páginas. O índice
-- parcial existente idx_products_active_not_deleted usa o predicado "is_deleted IS NOT TRUE",
-- que o planejador não reconhece como equivalente à forma da função, então não é usado.
-- O cliente (src/hooks/products/useSupplierSalesRanking.ts:48-61) chama a função 1 vez por
-- página de 1000 linhas, ~8 vezes por carga.
--
-- Correção: índice parcial (id) com o predicado EXATO da função -> Index Only Scan. Medido na
-- cópia: função 26,1 ms -> 7,7 ms; buffers 4.563 -> 178. Tamanho: ~300 kB. A função NÃO é
-- alterada (CREATE OR REPLACE exigiria derivar o corpo vivo de produção, fora do escopo).
-- NÃO VERIFICADO: o corpo da função em produção ser idêntico ao da cópia (se for diferente,
-- o índice só deixa de ser usado; não causa dano).
SET lock_timeout = '5min';
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_live_id_intel
  ON public.products (id)
  WHERE is_active = true AND (is_deleted IS NOT TRUE OR is_deleted IS NULL);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('public.idx_products_live_id_intel') AND indisvalid) THEN
    RAISE EXCEPTION 'idx_products_live_id_intel ausente ou INVÁLIDO após CREATE INDEX CONCURRENTLY — rode o rollback (DROP INDEX CONCURRENTLY) e reaplique';
  END IF;
END $$;
