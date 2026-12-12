-- Rollback: 20261209040002_grupos_similares_policies_admin
-- Volta ao estado só-leitura. Nenhum dado é tocado.
DROP POLICY IF EXISTS psg_admin_update ON public.product_similarity_groups;
DROP POLICY IF EXISTS psgm_admin_insert ON public.product_similarity_group_members;
DROP POLICY IF EXISTS psgm_admin_update ON public.product_similarity_group_members;
DROP POLICY IF EXISTS psgm_admin_delete ON public.product_similarity_group_members;
