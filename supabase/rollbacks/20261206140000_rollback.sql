-- Rollback de 20261206140000_dp_promo_colaboradores_publicos
--
-- A migration criou a funcao (nao existia antes: grep no historico de migracoes por
-- promo_colaboradores_publicos nao acha definicao anterior). O rollback a remove.
-- A tabela public.colaboradores NAO e criada por esta migration e fica intacta.

DROP FUNCTION IF EXISTS public.promo_colaboradores_publicos();
