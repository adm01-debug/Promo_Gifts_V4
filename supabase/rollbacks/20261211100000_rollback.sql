-- Rollback da migration 20261211100000
-- transaction: none (DROP INDEX CONCURRENTLY nao roda dentro de transacao)
-- Remove apenas o indice NOVO criado por ela; nenhuma outra estrutura e tocada.
DROP INDEX CONCURRENTLY IF EXISTS public.idx_pi_keyset_cover;
