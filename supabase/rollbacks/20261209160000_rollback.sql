-- Rollback: 20261209160000_fn_admin_discover_packagings
-- Remove o wrapper admin e devolve o EXECUTE de anon/PUBLIC nas funcoes de embalagem
-- (estado anterior: anon em todas; PUBLIC em fn_auto_discover_all_compatible_packagings e
-- fn_find_compatible_packagings). Nenhum dado e tocado.
-- Efeito no front: o botao "Calcular compatibilidades" passa a receber erro e mostra o toast.
DROP FUNCTION IF EXISTS public.fn_admin_discover_packagings(text, text, boolean);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.fn_auto_discover_all_compatible_packagings(text, text, boolean) TO anon;
    GRANT EXECUTE ON FUNCTION public.fn_find_compatible_packagings(uuid, integer) TO anon;
    GRANT EXECUTE ON FUNCTION public.fn_best_packaging_price(uuid, integer) TO anon;
    GRANT EXECUTE ON FUNCTION public.fn_count_products_by_packing() TO anon;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_auto_discover_all_compatible_packagings(text, text, boolean) TO PUBLIC;
  GRANT EXECUTE ON FUNCTION public.fn_find_compatible_packagings(uuid, integer) TO PUBLIC;
END
$$;
