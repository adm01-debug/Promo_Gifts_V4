-- Rollback de 20261128140000_price_history_trigger_and_read_access.sql
-- Reverte: trigger real de histórico de preços em products, policy de leitura
-- pública de price_history e os GRANTs de leitura do catálogo.
-- Não apaga dados de price_history (as linhas gravadas continuam válidas).

BEGIN;

DROP TRIGGER IF EXISTS trg_log_price_change_products ON public.products;

-- Restaura o trigger original (que existia antes) sem o WHEN novo.
DROP TRIGGER IF EXISTS trg_log_price_change ON public.product_variants;
CREATE TRIGGER trg_log_price_change
  AFTER UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_log_price_change();

-- Restaura o stub original de fn_log_price_change().
CREATE OR REPLACE FUNCTION public.fn_log_price_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $fn$
BEGIN
  RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_log_price_change() FROM PUBLIC;

DROP POLICY IF EXISTS "catalog_read_price_history" ON public.price_history;

REVOKE SELECT ON public.price_history FROM anon, authenticated;
REVOKE SELECT ON public.v_price_history_safe FROM anon, authenticated;

COMMIT;