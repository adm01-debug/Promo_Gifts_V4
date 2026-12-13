-- transaction: none
-- (CREATE INDEX CONCURRENTLY não roda dentro de transação. O opt-out exige a linha de
--  aprovação com o nome do dono, adicionada no momento da aplicação, nunca antes.)
-- Rollback: supabase/rollbacks/20261211100000_rollback.sql
-- Bloco 3.1 item 1 (Medallion v3.3): product_images, ~1,0 s por página de 1000 linhas
-- (pg_stat_statements de produção, 13/12: 1.679 + 283 + 286 chamadas, média 1.000-1.060 ms).
--
-- Causa: o painel de estoque (src/hooks/stock/stockFetcher.ts:270-290, via
-- fetchPaginatedFromBridge em 8 faixas de UUID) carrega a tabela inteira (~76 mil linhas) em
-- páginas de 1000: WHERE id >= lo AND id < hi ORDER BY id LIMIT 1000. O UUID é aleatório,
-- então percorrer a PK em ordem de id visita ~1 página do heap por linha (cópia local:
-- 1.010 buffers por página, 910 lidos do disco). Em produção, com cache frio, isso custa ~1 s.
--
-- Correção: índice cobrindo (id) INCLUDE das 8 colunas lidas + is_active e organization_id
-- (o filtro da policy product_images_select usa as duas), para o plano virar Index Only Scan.
-- Medido na cópia (papel authenticated): 1.010 -> 57 buffers; 17,7 ms (cache frio) -> 0,49 ms.
-- Tamanho 14 MB. Não altera policy, constraint nem resultado de consulta.
SET lock_timeout = '5min';
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_pi_keyset_cover
  ON public.product_images (id)
  INCLUDE (product_id, variant_id, supplier_code, url_cdn, is_primary, is_og_image, image_type, is_active, organization_id);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('public.idx_pi_keyset_cover') AND indisvalid) THEN
    RAISE EXCEPTION 'idx_pi_keyset_cover ausente ou INVÁLIDO após CREATE INDEX CONCURRENTLY — rode o rollback (DROP INDEX CONCURRENTLY) e reaplique';
  END IF;
END $$;
