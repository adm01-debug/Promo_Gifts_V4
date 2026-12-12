-- Rollback: 20261209020000_products_bloqueia_delete
-- Volta ao estado anterior: sem gatilhos de bloqueio, authenticated com GRANT DELETE
-- e a policy products_delete (owner/admin da organização) recriada como estava.
-- Nenhum dado é tocado. ATENÇÃO: reabre o apagamento físico de produto.
DROP TRIGGER IF EXISTS trg_products_block_truncate ON public.products;
DROP TRIGGER IF EXISTS trg_products_block_delete ON public.products;
DROP FUNCTION IF EXISTS public.fn_block_products_delete();

GRANT DELETE ON TABLE public.products TO authenticated;

DROP POLICY IF EXISTS products_delete ON public.products;
CREATE POLICY products_delete ON public.products
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (
    organization_id IN (
      SELECT uo.organization_id
      FROM public.user_organizations uo
      WHERE uo.user_id = (SELECT auth.uid() AS uid)
        AND uo.role = ANY (ARRAY['owner'::public.org_role, 'admin'::public.org_role])
    )
  );
