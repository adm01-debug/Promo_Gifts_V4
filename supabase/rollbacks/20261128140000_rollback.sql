-- Rollback de 20261128140000_price_history_trigger_and_read_access
-- Restaura fn_log_price_change() como stub, remove a policy de leitura do
-- catálogo e os GRANTs. NAO usar em condições normais -- o histórico de
-- preço volta a não registrar nada e a ficar ilegível pelo catálogo.

CREATE OR REPLACE FUNCTION public.fn_log_price_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $fn$
BEGIN
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_log_price_change_products ON public.products;

DROP TRIGGER IF EXISTS trg_log_price_change ON public.product_variants;
CREATE TRIGGER trg_log_price_change
  AFTER UPDATE ON public.product_variants
  FOR EACH ROW
  WHEN (OLD.updated_at IS DISTINCT FROM NEW.updated_at)
  EXECUTE FUNCTION public.fn_log_price_change();

DROP POLICY IF EXISTS "catalog_read_price_history" ON public.price_history;

REVOKE SELECT ON TABLE public.price_history FROM anon, authenticated;
REVOKE SELECT ON TABLE public.v_price_history_safe FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_log_price_change() FROM authenticated, service_role;
