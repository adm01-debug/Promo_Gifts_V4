-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103201000_desconto_real_sempre_do_servidor.sql
DROP TRIGGER IF EXISTS trg_quotes_calc_real_values ON public.quotes;
CREATE TRIGGER trg_quotes_calc_real_values
  BEFORE INSERT OR UPDATE OF subtotal, discount_amount, negotiation_markup_percent
  ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_calc_real_values();
commit;
