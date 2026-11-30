-- Migration: 20261129000600_rls_paridade_viva_e_trava_catalogo_profiles
-- Substitui 20261128160000_fix_anon_reachable_policies_sensitive_tables, removida
-- antes do apply (nunca entrou em supabase_migrations.schema_migrations, medido 2026-11-29).
--
-- Por que a 20261128160000 saiu: ela recriava 18 policies que NAO existem no banco vivo
-- (o gate Q05 as via porque migrations antigas as dropavam sem o prefixo public.), entre
-- elas INSERT livre em quotes/orders e UPDATE livre em companies, e abortaria no apply
-- porque public.company_contacts nao existe (CREATE POLICY -> 42P01).
--
-- O que esta faz:
-- (A) policies vivas que estavam TO public passam a TO authenticated com o predicado VIVO
--     (pg_policy, 2026-11-28); policies fantasma so recebem DROP POLICY IF EXISTS
--     (no-op em producao, limpa o corpus do Q05).
-- (B1) catalogo: 18 policies de escrita auto-referentes (qualquer usuario com profile
--     escrevia) passam a exigir owner/admin da org, mesmo padrao de suppliers.
--     Nenhum fluxo do app escreve nessas tabelas (so leitura; ingestao usa service_role).
-- (B2) profiles: trava de role/is_active/organization_id/id/user_id em escrita direta do
--     cliente (PostgREST). Caminhos legitimos (manage-users, anonymize-user via
--     service_role; sync de user_roles e handle_new_user via SECURITY DEFINER) passam.
-- (B3) webhook_dispatcher_log: leitura por user_roles (has_role), nao por profiles.role.
--
-- Rollback: supabase/rollbacks/20261129000600_rollback.sql (recria o DDL vivo medido em
-- 2026-11-28/29, remove trg_profiles_guard_privileged_columns e a funcao de guarda).
-- Apos o apply: atualizar .security/policies-baseline.json (Gate 1.13) com
-- node scripts/check-policies-baseline.mjs --update-baseline em PR separada.

-- A1. quotes (vivo: select/update TO public)
DROP POLICY IF EXISTS quotes_select_scope ON public.quotes;
CREATE POLICY quotes_select_scope ON public.quotes FOR SELECT TO authenticated
USING (
  user_is_org_member(organization_id)
  AND (is_coord_or_above((SELECT auth.uid())) OR seller_id = (SELECT auth.uid())
       OR created_by = (SELECT auth.uid()) OR assigned_to = (SELECT auth.uid()))
);

DROP POLICY IF EXISTS quotes_update_scope ON public.quotes;
CREATE POLICY quotes_update_scope ON public.quotes FOR UPDATE TO authenticated
USING (
  user_is_org_member(organization_id)
  AND (is_coord_or_above((SELECT auth.uid())) OR seller_id = (SELECT auth.uid())
       OR created_by = (SELECT auth.uid()) OR assigned_to = (SELECT auth.uid()))
)
WITH CHECK (
  user_is_org_member(organization_id)
  AND (is_coord_or_above((SELECT auth.uid())) OR seller_id = (SELECT auth.uid())
       OR created_by = (SELECT auth.uid()) OR assigned_to = (SELECT auth.uid()))
);

-- vivo ja e TO authenticated; recriado igual so para o corpus do Q05
DROP POLICY IF EXISTS org_members_create_quotes ON public.quotes;
CREATE POLICY org_members_create_quotes ON public.quotes FOR INSERT TO authenticated
WITH CHECK (
  user_is_org_member(organization_id)
  AND (is_coord_or_above((SELECT auth.uid())) OR seller_id = (SELECT auth.uid()))
);

-- fantasmas (nao existem vivas)
DROP POLICY IF EXISTS "Users can view own quotes" ON public.quotes;
DROP POLICY IF EXISTS "Authenticated users can create quotes" ON public.quotes;
DROP POLICY IF EXISTS "Users can update own quotes" ON public.quotes;
DROP POLICY IF EXISTS "Admins can delete quotes" ON public.quotes;
DROP POLICY IF EXISTS "Sellers can delete their own quotes" ON public.quotes;

-- A2. orders (vivo: select/update/delete TO public)
DROP POLICY IF EXISTS orders_select ON public.orders;
CREATE POLICY orders_select ON public.orders FOR SELECT TO authenticated
USING (
  (SELECT can_view_all_sales())
  OR ((SELECT has_role((SELECT auth.uid()), 'supervisor'::app_role))
      AND (organization_id IS NULL
           OR organization_id IN (SELECT get_user_org_ids((SELECT auth.uid())))))
  OR seller_id = (SELECT auth.uid())
);

DROP POLICY IF EXISTS orders_update ON public.orders;
CREATE POLICY orders_update ON public.orders FOR UPDATE TO authenticated
USING (
  (SELECT can_view_all_sales())
  OR ((SELECT has_role((SELECT auth.uid()), 'supervisor'::app_role))
      AND (organization_id IS NULL
           OR organization_id IN (SELECT get_user_org_ids((SELECT auth.uid())))))
  OR seller_id = (SELECT auth.uid())
)
WITH CHECK (
  (SELECT can_view_all_sales())
  OR ((SELECT has_role((SELECT auth.uid()), 'supervisor'::app_role))
      AND (organization_id IS NULL
           OR organization_id IN (SELECT get_user_org_ids((SELECT auth.uid())))))
  OR seller_id = (SELECT auth.uid())
);

DROP POLICY IF EXISTS orders_delete ON public.orders;
CREATE POLICY orders_delete ON public.orders FOR DELETE TO authenticated
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
DROP POLICY IF EXISTS "Authenticated users can create orders" ON public.orders;
DROP POLICY IF EXISTS "Users can update own orders" ON public.orders;
DROP POLICY IF EXISTS "Sellers can view their own orders" ON public.orders;
DROP POLICY IF EXISTS "Sellers can create orders" ON public.orders;
DROP POLICY IF EXISTS "Sellers can update their own orders" ON public.orders;
DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;

-- A3. profiles (vivo: insert/update TO public; predicado em user_id)
DROP POLICY IF EXISTS profiles_insert ON public.profiles;
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT auth.uid()) = id);

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Managers can view department profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;

-- A4. companies / company_contacts (fantasmas)
DROP POLICY IF EXISTS "Admins can manage companies" ON public.companies;
DROP POLICY IF EXISTS "Sellers can create companies" ON public.companies;
DROP POLICY IF EXISTS "Sellers can update companies" ON public.companies;
DO $do$
BEGIN
  IF to_regclass('public.company_contacts') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Authenticated users can manage contacts" ON public.company_contacts';
  END IF;
END
$do$;

-- B1. catalogo: escrita so para owner/admin da org (mesmo padrao de suppliers)
DROP POLICY IF EXISTS mt_insert ON public.material_types;
DROP POLICY IF EXISTS mt_update ON public.material_types;
DROP POLICY IF EXISTS mt_delete ON public.material_types;
CREATE POLICY mt_insert ON public.material_types FOR INSERT TO authenticated
WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY mt_update ON public.material_types FOR UPDATE TO authenticated
USING (is_org_owner_or_admin(organization_id)) WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY mt_delete ON public.material_types FOR DELETE TO authenticated
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS mv_insert ON public.material_variations;
DROP POLICY IF EXISTS mv_update ON public.material_variations;
DROP POLICY IF EXISTS mv_delete ON public.material_variations;
CREATE POLICY mv_insert ON public.material_variations FOR INSERT TO authenticated
WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY mv_update ON public.material_variations FOR UPDATE TO authenticated
USING (is_org_owner_or_admin(organization_id)) WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY mv_delete ON public.material_variations FOR DELETE TO authenticated
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS attribute_definitions_insert_policy ON public.attribute_definitions;
DROP POLICY IF EXISTS attribute_definitions_update_policy ON public.attribute_definitions;
DROP POLICY IF EXISTS attribute_definitions_delete_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_insert_policy ON public.attribute_definitions FOR INSERT TO authenticated
WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY attribute_definitions_update_policy ON public.attribute_definitions FOR UPDATE TO authenticated
USING (is_org_owner_or_admin(organization_id)) WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY attribute_definitions_delete_policy ON public.attribute_definitions FOR DELETE TO authenticated
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS attribute_groups_insert_policy ON public.attribute_groups;
DROP POLICY IF EXISTS attribute_groups_update_policy ON public.attribute_groups;
DROP POLICY IF EXISTS attribute_groups_delete_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_insert_policy ON public.attribute_groups FOR INSERT TO authenticated
WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY attribute_groups_update_policy ON public.attribute_groups FOR UPDATE TO authenticated
USING (is_org_owner_or_admin(organization_id)) WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY attribute_groups_delete_policy ON public.attribute_groups FOR DELETE TO authenticated
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS supplier_attribute_definitions_insert_policy ON public.supplier_attribute_definitions;
DROP POLICY IF EXISTS supplier_attribute_definitions_update_policy ON public.supplier_attribute_definitions;
DROP POLICY IF EXISTS supplier_attribute_definitions_delete_policy ON public.supplier_attribute_definitions;
CREATE POLICY supplier_attribute_definitions_insert_policy ON public.supplier_attribute_definitions FOR INSERT TO authenticated
WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY supplier_attribute_definitions_update_policy ON public.supplier_attribute_definitions FOR UPDATE TO authenticated
USING (is_org_owner_or_admin(organization_id)) WITH CHECK (is_org_owner_or_admin(organization_id));
CREATE POLICY supplier_attribute_definitions_delete_policy ON public.supplier_attribute_definitions FOR DELETE TO authenticated
USING (is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS sm_insert ON public.supplier_materials;
DROP POLICY IF EXISTS sm_update ON public.supplier_materials;
DROP POLICY IF EXISTS sm_delete ON public.supplier_materials;
CREATE POLICY sm_insert ON public.supplier_materials FOR INSERT TO authenticated
WITH CHECK (supplier_id IN (SELECT s.id FROM public.suppliers s WHERE is_org_owner_or_admin(s.organization_id)));
CREATE POLICY sm_update ON public.supplier_materials FOR UPDATE TO authenticated
USING (supplier_id IN (SELECT s.id FROM public.suppliers s WHERE is_org_owner_or_admin(s.organization_id)))
WITH CHECK (supplier_id IN (SELECT s.id FROM public.suppliers s WHERE is_org_owner_or_admin(s.organization_id)));
CREATE POLICY sm_delete ON public.supplier_materials FOR DELETE TO authenticated
USING (supplier_id IN (SELECT s.id FROM public.suppliers s WHERE is_org_owner_or_admin(s.organization_id)));

-- B2. profiles: trava de colunas privilegiadas em escrita direta do cliente.
-- SECURITY INVOKER de proposito: current_user identifica o caminho.
--   PostgREST do cliente                        -> authenticated (bloqueia)
--   manage-users / anonymize-user               -> service_role  (passa)
--   fn_sync_profile_role_from_user_roles,
--   handle_new_user (SECURITY DEFINER, postgres) -> postgres      (passa)
-- auth.uid() nao serve de criterio: no caminho admin do front (user_roles -> trigger de
-- sync) auth.uid() e o uid do admin.
CREATE OR REPLACE FUNCTION public.fn_profiles_guard_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.role := 'sales';
    NEW.is_active := true;
    NEW.organization_id := NULL;
    RETURN NEW;
  END IF;
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'profiles: role, is_active e organization_id mudam so pelo fluxo administrativo'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public.fn_profiles_guard_privileged_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profiles_guard_privileged_columns ON public.profiles;
CREATE TRIGGER trg_profiles_guard_privileged_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.fn_profiles_guard_privileged_columns();

-- B3. webhook_dispatcher_log: confiar em user_roles, nao em profiles.role
DROP POLICY IF EXISTS "Admins podem ler dispatcher_log" ON public.webhook_dispatcher_log;
CREATE POLICY "Admins podem ler dispatcher_log" ON public.webhook_dispatcher_log FOR SELECT TO authenticated
USING (has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'dev'::app_role));
