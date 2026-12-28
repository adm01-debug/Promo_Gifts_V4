-- Rollback de 20270103201000_desconto_real_sempre_do_servidor.sql
DROP TRIGGER IF EXISTS trg_quotes_calc_real_values ON public.quotes;
CREATE TRIGGER trg_quotes_calc_real_values
  BEFORE INSERT OR UPDATE OF subtotal, discount_amount, negotiation_markup_percent
  ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_calc_real_values();
