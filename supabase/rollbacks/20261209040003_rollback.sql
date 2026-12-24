-- Rollback: 20261209040003_product_faqs_policies_admin
-- Volta ao estado só-leitura pública (is_active = true). Nenhum dado é tocado.
DROP POLICY IF EXISTS product_faqs_admin_select ON public.product_faqs;
DROP POLICY IF EXISTS product_faqs_admin_insert ON public.product_faqs;
DROP POLICY IF EXISTS product_faqs_admin_update ON public.product_faqs;
