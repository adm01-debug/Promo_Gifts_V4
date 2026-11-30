-- Rollback: 20261129000600_rls_paridade_viva_e_trava_catalogo_profiles
-- Recria o DDL VIVO medido em 2026-11-29 (pg_policy + pg_get_expr) das 27 policies
-- alteradas e remove a trava de profiles. As policies fantasma que a migration so
-- dropa (no-op em producao) nao existiam vivas e por isso nao sao recriadas.
-- ATENCAO: reverter reabre a escrita do catalogo para qualquer usuario com profile e a
-- edicao de role/is_active pelo proprio usuario.

DROP TRIGGER IF EXISTS trg_profiles_guard_privileged_columns ON public.profiles;
DROP FUNCTION IF EXISTS public.fn_profiles_guard_privileged_columns();

DROP POLICY IF EXISTS attribute_definitions_delete_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_delete_policy ON public.attribute_definitions AS PERMISSIVE FOR DELETE TO public
USING ((organization_id IN ( SELECT attribute_definitions.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS attribute_definitions_insert_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_insert_policy ON public.attribute_definitions AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((organization_id IN ( SELECT attribute_definitions.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS attribute_definitions_update_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_update_policy ON public.attribute_definitions AS PERMISSIVE FOR UPDATE TO public
USING ((organization_id IN ( SELECT attribute_definitions.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS attribute_groups_delete_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_delete_policy ON public.attribute_groups AS PERMISSIVE FOR DELETE TO public
USING ((organization_id IN ( SELECT attribute_groups.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS attribute_groups_insert_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_insert_policy ON public.attribute_groups AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((organization_id IN ( SELECT attribute_groups.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS attribute_groups_update_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_update_policy ON public.attribute_groups AS PERMISSIVE FOR UPDATE TO public
USING ((organization_id IN ( SELECT attribute_groups.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS mt_delete ON public.material_types;
CREATE POLICY mt_delete ON public.material_types AS PERMISSIVE FOR DELETE TO public
USING ((organization_id IN ( SELECT material_types.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS mt_insert ON public.material_types;
CREATE POLICY mt_insert ON public.material_types AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((organization_id IN ( SELECT material_types.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS mt_update ON public.material_types;
CREATE POLICY mt_update ON public.material_types AS PERMISSIVE FOR UPDATE TO public
USING ((organization_id IN ( SELECT material_types.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS mv_delete ON public.material_variations;
CREATE POLICY mv_delete ON public.material_variations AS PERMISSIVE FOR DELETE TO public
USING ((organization_id IN ( SELECT material_variations.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS mv_insert ON public.material_variations;
CREATE POLICY mv_insert ON public.material_variations AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((organization_id IN ( SELECT material_variations.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS mv_update ON public.material_variations;
CREATE POLICY mv_update ON public.material_variations AS PERMISSIVE FOR UPDATE TO public
USING ((organization_id IN ( SELECT material_variations.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS orders_delete ON public.orders;
CREATE POLICY orders_delete ON public.orders AS PERMISSIVE FOR DELETE TO public
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS orders_select ON public.orders;
CREATE POLICY orders_select ON public.orders AS PERMISSIVE FOR SELECT TO public
USING ((( SELECT can_view_all_sales() AS can_view_all_sales) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))) OR (seller_id = ( SELECT auth.uid() AS uid))));

DROP POLICY IF EXISTS orders_update ON public.orders;
CREATE POLICY orders_update ON public.orders AS PERMISSIVE FOR UPDATE TO public
USING ((( SELECT can_view_all_sales() AS can_view_all_sales) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))) OR (seller_id = ( SELECT auth.uid() AS uid))))
WITH CHECK ((( SELECT can_view_all_sales() AS can_view_all_sales) OR (( SELECT has_role(( SELECT auth.uid() AS uid), 'supervisor'::app_role) AS has_role) AND ((organization_id IS NULL) OR (organization_id IN ( SELECT get_user_org_ids(( SELECT auth.uid() AS uid)) AS get_user_org_ids)))) OR (seller_id = ( SELECT auth.uid() AS uid))));

DROP POLICY IF EXISTS profiles_insert ON public.profiles;
CREATE POLICY profiles_insert ON public.profiles AS PERMISSIVE FOR INSERT TO public
WITH CHECK (((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) AND (( SELECT ( SELECT auth.uid() AS uid) AS uid) = id)));

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles AS PERMISSIVE FOR UPDATE TO public
USING ((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id))
WITH CHECK ((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id));

DROP POLICY IF EXISTS org_members_create_quotes ON public.quotes;
CREATE POLICY org_members_create_quotes ON public.quotes AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK ((user_is_org_member(organization_id) AND (is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (seller_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS quotes_select_scope ON public.quotes;
CREATE POLICY quotes_select_scope ON public.quotes AS PERMISSIVE FOR SELECT TO public
USING ((user_is_org_member(organization_id) AND (is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (seller_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (created_by = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (assigned_to = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS quotes_update_scope ON public.quotes;
CREATE POLICY quotes_update_scope ON public.quotes AS PERMISSIVE FOR UPDATE TO public
USING ((user_is_org_member(organization_id) AND (is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (seller_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (created_by = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (assigned_to = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))))
WITH CHECK ((user_is_org_member(organization_id) AND (is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (seller_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (created_by = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (assigned_to = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS supplier_attribute_definitions_delete_policy ON public.supplier_attribute_definitions;
CREATE POLICY supplier_attribute_definitions_delete_policy ON public.supplier_attribute_definitions AS PERMISSIVE FOR DELETE TO public
USING ((organization_id IN ( SELECT supplier_attribute_definitions.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS supplier_attribute_definitions_insert_policy ON public.supplier_attribute_definitions;
CREATE POLICY supplier_attribute_definitions_insert_policy ON public.supplier_attribute_definitions AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((organization_id IN ( SELECT supplier_attribute_definitions.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS supplier_attribute_definitions_update_policy ON public.supplier_attribute_definitions;
CREATE POLICY supplier_attribute_definitions_update_policy ON public.supplier_attribute_definitions AS PERMISSIVE FOR UPDATE TO public
USING ((organization_id IN ( SELECT supplier_attribute_definitions.organization_id
   FROM profiles
  WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));

DROP POLICY IF EXISTS sm_delete ON public.supplier_materials;
CREATE POLICY sm_delete ON public.supplier_materials AS PERMISSIVE FOR DELETE TO public
USING ((supplier_id IN ( SELECT suppliers.id
   FROM suppliers
  WHERE (suppliers.organization_id IN ( SELECT suppliers.organization_id
           FROM profiles
          WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))))));

DROP POLICY IF EXISTS sm_insert ON public.supplier_materials;
CREATE POLICY sm_insert ON public.supplier_materials AS PERMISSIVE FOR INSERT TO public
WITH CHECK ((supplier_id IN ( SELECT suppliers.id
   FROM suppliers
  WHERE (suppliers.organization_id IN ( SELECT suppliers.organization_id
           FROM profiles
          WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))))));

DROP POLICY IF EXISTS sm_update ON public.supplier_materials;
CREATE POLICY sm_update ON public.supplier_materials AS PERMISSIVE FOR UPDATE TO public
USING ((supplier_id IN ( SELECT suppliers.id
   FROM suppliers
  WHERE (suppliers.organization_id IN ( SELECT suppliers.organization_id
           FROM profiles
          WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))))));

DROP POLICY IF EXISTS "Admins podem ler dispatcher_log" ON public.webhook_dispatcher_log;
CREATE POLICY "Admins podem ler dispatcher_log" ON public.webhook_dispatcher_log AS PERMISSIVE FOR SELECT TO authenticated
USING ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) AND (profiles.role = 'admin'::text)))));
