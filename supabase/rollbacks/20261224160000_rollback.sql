-- Rollback: 20261224160000_corrige_tautologia_rls_atributos.sql
-- Restaura o texto ANTERIOR das 8 policies (auto-referente), que e o estado que estava
-- em producao em 2026-12-13. Usar apenas se a policy por organizacao quebrar a leitura.
BEGIN;

DROP POLICY IF EXISTS attribute_definitions_select_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_select_policy ON public.attribute_definitions
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT attribute_definitions.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS attribute_definitions_insert_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_insert_policy ON public.attribute_definitions
  FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT attribute_definitions.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS attribute_definitions_update_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_update_policy ON public.attribute_definitions
  FOR UPDATE TO authenticated
  USING (organization_id IN (SELECT attribute_definitions.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())))
  WITH CHECK (public.is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS attribute_definitions_delete_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_delete_policy ON public.attribute_definitions
  FOR DELETE TO authenticated
  USING (organization_id IN (SELECT attribute_definitions.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS attribute_groups_select_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_select_policy ON public.attribute_groups
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT attribute_groups.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS attribute_groups_insert_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_insert_policy ON public.attribute_groups
  FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT attribute_groups.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS attribute_groups_update_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_update_policy ON public.attribute_groups
  FOR UPDATE TO authenticated
  USING (organization_id IN (SELECT attribute_groups.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())))
  WITH CHECK (public.is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS attribute_groups_delete_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_delete_policy ON public.attribute_groups
  FOR DELETE TO authenticated
  USING (organization_id IN (SELECT attribute_groups.organization_id FROM public.profiles WHERE profiles.id = (SELECT auth.uid())));

COMMIT;