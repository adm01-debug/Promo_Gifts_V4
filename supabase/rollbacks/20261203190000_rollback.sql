-- Rollback: 20261203190000_quotes_status_transitions_guard
-- Remove o guard de transicoes de status de orcamento (P0 #60).
-- Sem efeito em dados: o trigger nunca gravou nada.

DROP TRIGGER IF EXISTS trg_quotes_assert_status_transition ON public.quotes;
DROP FUNCTION IF EXISTS public.fn_quotes_assert_status_transition();