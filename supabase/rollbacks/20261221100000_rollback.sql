-- Rollback de 20261221100000_alcada_desconto_por_valor.sql (L95).
-- Remove o trigger e a funcao. A coluna approval_required_above_amount fica: sem o trigger
-- ela e inerte e preserva qualquer teto que o admin tenha configurado.
DROP TRIGGER IF EXISTS trg_quotes_validate_discount_amount ON public.quotes;
DROP FUNCTION IF EXISTS public.fn_quotes_validate_discount_amount();

COMMENT ON COLUMN public.seller_discount_limits.approval_required_above_amount IS
  'INERTE (rollback de 20261221100000): nenhum trigger le esta coluna.';
