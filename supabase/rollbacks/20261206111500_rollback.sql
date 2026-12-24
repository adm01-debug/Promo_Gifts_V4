-- Rollback da 20261206111500_fix_rls_tautologia_organization.sql
-- Restaura as 5 policies de SELECT exatamente como estavam (com a tautologia e
-- sem clausula TO, ou seja PUBLIC) e devolve organization_id a NULL nos perfis
-- registrados em public._bkp_profiles_org_20261206.
BEGIN;

DROP POLICY IF EXISTS attribute_definitions_select_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_select_policy ON public.attribute_definitions
  FOR SELECT USING (
    organization_id IN (SELECT attribute_definitions.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS attribute_groups_select_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_select_policy ON public.attribute_groups
  FOR SELECT USING (
    organization_id IN (SELECT attribute_groups.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS mv_select ON public.material_variations;
CREATE POLICY mv_select ON public.material_variations
  FOR SELECT USING (
    organization_id IN (SELECT material_variations.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS supplier_attribute_definitions_select_policy ON public.supplier_attribute_definitions;
CREATE POLICY supplier_attribute_definitions_select_policy ON public.supplier_attribute_definitions
  FOR SELECT USING (
    organization_id IN (SELECT supplier_attribute_definitions.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS sm_select ON public.supplier_materials;
CREATE POLICY sm_select ON public.supplier_materials
  FOR SELECT USING (
    supplier_id IN (SELECT suppliers.id FROM suppliers
      WHERE suppliers.organization_id IN (SELECT suppliers.organization_id FROM profiles
        WHERE profiles.id = (SELECT auth.uid()))));

DO $$
BEGIN
  IF to_regclass('public._bkp_profiles_org_20261206') IS NULL THEN
    RAISE NOTICE 'Sem copia _bkp_profiles_org_20261206: organization_id nao foi revertido.';
  ELSE
    UPDATE public.profiles p
    SET organization_id = NULL
    FROM public._bkp_profiles_org_20261206 b
    WHERE p.id = b.id AND b.organization_id IS NULL;
  END IF;
END
$$;

COMMIT;
