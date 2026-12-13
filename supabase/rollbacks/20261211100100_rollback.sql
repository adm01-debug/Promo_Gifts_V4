-- Rollback da migration 20261211100100
-- transaction: none (DROP INDEX CONCURRENTLY nao roda dentro de transacao)
-- Remove apenas o indice NOVO criado por ela; nenhuma outra estrutura e tocada.
DROP INDEX CONCURRENTLY IF EXISTS public.idx_vss_keyset_cover_active;
