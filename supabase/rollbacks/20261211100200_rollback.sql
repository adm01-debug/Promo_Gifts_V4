-- Rollback da migration 20261211100200
-- transaction: none (DROP INDEX CONCURRENTLY nao roda dentro de transacao)
-- Remove apenas o indice NOVO criado por ela; nenhuma outra estrutura e tocada.
DROP INDEX CONCURRENTLY IF EXISTS public.idx_sds_product_date_cover;
