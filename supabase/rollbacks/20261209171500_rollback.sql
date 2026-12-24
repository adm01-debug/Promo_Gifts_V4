-- Rollback: 20261209171500_embalagens_vinculo_manual_admin
-- Remove as policies de escrita (volta a só leitura pública) e devolve EXECUTE a anon.
-- Nenhum dado é tocado. Efeito no front: o botão "Vincular caixa" volta a receber 42501
-- (toast de erro); a chamada de fn_product_has_packaging por anon volta a funcionar (devolve false).
DROP POLICY IF EXISTS product_packaging_compatibility_admin_insert
  ON public.product_packaging_compatibility;
DROP POLICY IF EXISTS product_packaging_compatibility_admin_update
  ON public.product_packaging_compatibility;
GRANT EXECUTE ON FUNCTION public.fn_add_packaging_compatibility(uuid, uuid, character varying, boolean)
  TO anon;
GRANT EXECUTE ON FUNCTION public.fn_product_has_packaging(uuid) TO anon;
