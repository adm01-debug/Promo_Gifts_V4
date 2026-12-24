-- Rollback de 20261201000849_price_history_trigger_and_read_access
-- Devolve EXATAMENTE o estado de produção medido em 2026-12-01 antes do apply:
--   - fn_log_price_change(): stub, SEM security definer, search_path = public;
--     ACL {postgres, service_role, authenticated} = EXECUTE.
--   - trg_log_price_change em product_variants: AFTER UPDATE, sem WHEN.
--   - sem trigger em products; sem policy catalog_read_price_history.
--   - anon sem GRANT em price_history/v_price_history_safe; authenticated
--     MANTÉM os grants que já tinha (não revogar).
-- Não apaga linhas de price_history (gravadas pelo trigger continuam válidas).
-- NAO usar em condições normais: o histórico volta a não registrar nada.

DROP TRIGGER IF EXISTS trg_log_price_change_products ON public.products;

CREATE OR REPLACE FUNCTION public.fn_log_price_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $fn$
BEGIN
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_log_price_change ON public.product_variants;
CREATE TRIGGER trg_log_price_change
  AFTER UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_log_price_change();

DROP POLICY IF EXISTS "catalog_read_price_history" ON public.price_history;

REVOKE SELECT ON TABLE public.price_history FROM anon;
REVOKE SELECT ON TABLE public.v_price_history_safe FROM anon;

REVOKE ALL ON FUNCTION public.fn_log_price_change() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_log_price_change() TO authenticated, service_role;
