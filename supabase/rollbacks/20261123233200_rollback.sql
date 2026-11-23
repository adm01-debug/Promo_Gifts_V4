-- Rollback de 20261123233200_reconcile_rls_policies_live_state.sql
-- Restaura as definicoes anteriores (as do baseline b9b74e0f).
BEGIN;

-- orders

DROP POLICY IF EXISTS "orders_insert" ON public.orders;
CREATE POLICY "orders_insert" ON public.orders AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (
(can_view_all_sales() OR (seller_id = auth.uid()))
);

DROP POLICY IF EXISTS "orders_select" ON public.orders;
CREATE POLICY "orders_select" ON public.orders AS PERMISSIVE FOR SELECT TO PUBLIC USING (
(can_view_all_sales() OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))) OR (seller_id = auth.uid()))
);

DROP POLICY IF EXISTS "orders_update" ON public.orders;
CREATE POLICY "orders_update" ON public.orders AS PERMISSIVE FOR UPDATE TO PUBLIC USING (
(can_view_all_sales() OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))) OR (seller_id = auth.uid()))
) WITH CHECK (
(can_view_all_sales() OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))) OR (seller_id = auth.uid()))
);

-- order_items

DROP POLICY IF EXISTS "order_items_insert" ON public.order_items;
CREATE POLICY "order_items_insert" ON public.order_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (
(can_view_all_sales() OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = auth.uid()) OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))))))))
);

DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
CREATE POLICY "order_items_select" ON public.order_items AS PERMISSIVE FOR SELECT TO PUBLIC USING (
(can_view_all_sales() OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = auth.uid()) OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))))))))
);

DROP POLICY IF EXISTS "order_items_update" ON public.order_items;
CREATE POLICY "order_items_update" ON public.order_items AS PERMISSIVE FOR UPDATE TO PUBLIC USING (
(can_view_all_sales() OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = auth.uid()) OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))))))))
) WITH CHECK (
(can_view_all_sales() OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.seller_id = auth.uid()) OR (has_role(auth.uid(), 'supervisor'::app_role) AND ((o.organization_id IS NULL) OR (o.organization_id IN ( SELECT get_user_org_ids(auth.uid()) AS get_user_org_ids)))))))))
);

-- product_commemorative_dates

DROP POLICY IF EXISTS "pcd_oa_read_all" ON public.product_commemorative_dates;
CREATE POLICY "pcd_oa_read_all" ON public.product_commemorative_dates AS PERMISSIVE FOR SELECT TO authenticated USING (
(EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_commemorative_dates.product_id) AND (p.organization_id IN ( SELECT uo.organization_id
           FROM user_organizations uo
          WHERE ((uo.user_id = ( SELECT auth.uid() AS uid)) AND (uo.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role]))))))))
);

DROP POLICY IF EXISTS "pcd_read_public" ON public.product_commemorative_dates;
CREATE POLICY "pcd_read_public" ON public.product_commemorative_dates AS PERMISSIVE FOR SELECT TO anon, authenticated USING (
(is_active = true)
);

COMMIT;