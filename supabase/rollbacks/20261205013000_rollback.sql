-- Rollback: 20261205013000_revoke_anon_exec_fn_variant_stock_freshness
-- Restaura o estado anterior (anon com EXECUTE). Nenhum dado e tocado.
REVOKE ALL ON FUNCTION public.fn_variant_stock_freshness(uuid[]) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO service_role;
  END IF;
END
$$;
