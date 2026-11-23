-- Reconciliacao: policies de RLS que hoje estao vivas em producao e nao tinham
-- migration correspondente.
--
-- Origem: o assistente de IA do Supabase aplicou estes ajustes no banco de producao
-- (projeto doufsxqlfjyuvxuezpln) em 2026-11-23, com autorizacao do dono do negocio,
-- como melhoria indicada por ele. O Gate 1.13 (check-policies-baseline --require-live)
-- passou a acusar drift porque o repo nao tinha registro da mudanca.
--
-- Este arquivo NAO precisa ser aplicado: o estado vivo ja e este. Ele existe para que
-- um banco criado a partir de supabase/migrations chegue exatamente ao mesmo estado,
-- e para deixar o registro auditavel da decisao.
--
-- Mudancas reais (as demais sao reescrita equivalente com initplan do Postgres):
--   * product_commemorative_dates.pcd_oa_read_all: passa a liberar tambem registros
--     ativos (is_active = true) para qualquer usuario autenticado.
--   * product_commemorative_dates.pcd_read_public: deixa de valer para authenticated,
--     que agora cai no pcd_oa_read_all; so anon usa esta policy.
--   * orders.* / order_items.*: mesmo predicado, reescrito como
--     ( SELECT auth.uid() AS uid) / ( SELECT can_view_all_sales() AS can_view_all_sales)
--     ? forma otimizada (initplan) que o Supabase aplica ao salvar pela interface.
--
-- Baseline assinado correspondente: .security/policies-baseline.json (PR de seed
-- 2026-11-23, sha256 4c8abf7a6b496f5d5108a57d8851e95f05e7f646811f08b7a382c0f5cf2bf32b).



-- Rollback: supabase/rollbacks/20261123233200_rollback.sql
-- ATENCAO: nao aplicar via db-apply-migration.yml. O estado vivo ja e este;
-- este arquivo existe para reprodutibilidade e registro auditavel.

BEGIN;

-- orders

DROP POLICY IF EXISTS "orders_insert" ON public.orders;
CREATE POLICY "orders_insert" ON public.orders AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (seller_id = ( SELECT auth.uid() AS uid)))
);

DROP POLICY IF EXISTS "orders_select" ON public.orders;
CREATE POLICY "orders_select" ON public.orders AS PERMISSIVE FOR SELECT TO PUBLIC USING (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))) OR (seller_id = ( SELECT auth.uid() AS uid)))
);

DROP POLICY IF EXISTS "orders_update" ON public.orders;
CREATE POLICY "orders_update" ON public.orders AS PERMISSIVE FOR UPDATE TO PUBLIC USING (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))) OR (seller_id = ( SELECT auth.uid() AS uid)))
) WITH CHECK (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))) OR (seller_id = ( SELECT auth.uid() AS uid)))
);

-- order_items

DROP POLICY IF EXISTS "order_items_insert" ON public.order_items;
CREATE POLICY "order_items_insert" ON public.order_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))
);

DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
CREATE POLICY "order_items_select" ON public.order_items AS PERMISSIVE FOR SELECT TO PUBLIC USING (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))
);

DROP POLICY IF EXISTS "order_items_update" ON public.order_items;
CREATE POLICY "order_items_update" ON public.order_items AS PERMISSIVE FOR UPDATE TO PUBLIC USING (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))
) WITH CHECK (
(( SELECT can_view_all_sales() AS can_view_all_sales) OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = ( SELECT auth.uid() AS uid)) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))))))))
);

-- product_commemorative_dates

DROP POLICY IF EXISTS "pcd_oa_read_all" ON public.product_commemorative_dates;
CREATE POLICY "pcd_oa_read_all" ON public.product_commemorative_dates AS PERMISSIVE FOR SELECT TO authenticated USING (
((is_active = true) OR (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id
           FROM user_organizations uo
          WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role])))))))))
);

DROP POLICY IF EXISTS "pcd_read_public" ON public.product_commemorative_dates;
CREATE POLICY "pcd_read_public" ON public.product_commemorative_dates AS PERMISSIVE FOR SELECT TO anon USING (
(is_active = true)
);

COMMIT;