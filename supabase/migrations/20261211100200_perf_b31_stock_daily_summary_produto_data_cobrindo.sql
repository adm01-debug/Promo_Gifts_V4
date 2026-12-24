-- transaction: none
-- (CREATE INDEX CONCURRENTLY não roda dentro de transação. O opt-out exige a linha de
--  aprovação com o nome do dono, adicionada no momento da aplicação, nunca antes.)
-- Rollback: supabase/rollbacks/20261211100200_rollback.sql
-- Bloco 3.1 item 2 (Medallion v3.3): stock_daily_summary, 168 ms x 35.664 chamadas
-- (produção, 13/12; 3,7 M linhas, 1,4 GB).
--
-- Causa: as sparklines do catálogo (src/hooks/intelligence/useSparklineSales.tsx:128-140) leem
-- WHERE product_id = ANY(50 ids) AND summary_date >= hoje-90d ORDER BY summary_date LIMIT 1000.
-- O índice idx_daily_product_date (product_id, summary_date DESC) acha as linhas, mas cada uma
-- exige o heap: cópia local, Bitmap Heap Scan com 9.195 buffers (9.012 lidos do disco) para
-- ~10,7 mil linhas.
--
-- Correção: índice cobrindo (product_id, summary_date) INCLUDE (variant_id, units_depleted,
-- units_restocked, stock_close) -> Index Only Scan. Medido na cópia (papel authenticated, 50
-- produtos): 9.195 -> 709 buffers; 43,0 ms (cache frio) -> 3,0 ms; 11,3 ms (quente) -> 2,6 ms.
-- Custo: 225 MB (a tabela tem 1,4 GB; idx_daily_product_date tem 71 MB). Escrita: só a linha
-- do dia corrente é atualizada (fn_aggregate_stock_daily, ON CONFLICT DO UPDATE de
-- stock_close/units_*), então o custo extra de escrita é pequeno. Nenhum dado é resumido,
-- apagado nem recalculado (decisão do dono 10/12). idx_daily_product_date NÃO é removido.
-- Aplicar fora das janelas 22:30 e 03:15 (crons de agregação diária).
SET lock_timeout = '5min';
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sds_product_date_cover
  ON public.stock_daily_summary (product_id, summary_date)
  INCLUDE (variant_id, units_depleted, units_restocked, stock_close);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('public.idx_sds_product_date_cover') AND indisvalid) THEN
    RAISE EXCEPTION 'idx_sds_product_date_cover ausente ou INVÁLIDO após CREATE INDEX CONCURRENTLY — rode o rollback (DROP INDEX CONCURRENTLY) e reaplique';
  END IF;
END $$;
