-- Desconto real do orcamento: calculado pelo servidor em toda mudanca que o afeta.
--
-- Rollback: supabase/rollbacks/20270103201000_rollback.sql
--
-- O gatilho rodava quando mudavam subtotal, valor do desconto ou margem de negociacao. Passa a rodar tambem
-- quando mudam o percentual do desconto e as duas colunas calculadas (real_subtotal e real_discount_percent):
-- o valor gravado e sempre o da conta. A funcao e a mesma; vale antes e depois da 20270103130000.
-- Nao recalcula orcamento existente. Reaplicavel.

DROP TRIGGER IF EXISTS trg_quotes_calc_real_values ON public.quotes;
CREATE TRIGGER trg_quotes_calc_real_values
  BEFORE INSERT OR UPDATE OF subtotal, discount_percent, discount_amount, negotiation_markup_percent,
    real_subtotal, real_discount_percent
  ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_calc_real_values();
