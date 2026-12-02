-- Rollback de 20261130011644_fix_select_self_reference_catalog_policies
-- Restaura o predicado anterior (tautologico) exatamente como estava em produção.
-- NAO usar em condições normais -- reintroduz o vazamento cross-tenant de leitura
-- descrito na migration. Só para reverter em caso de regressão funcional.

DROP POLICY IF EXISTS "attribute_definitions_select_policy" ON public.attribute_definitions;
CREATE POLICY "attribute_definitions_select_policy" ON public.attribute_definitions
  FOR SELECT
  TO public
  USING (organization_id IN (
    SELECT attribute_definitions.organization_id
    FROM profiles
    WHERE profiles.id = (SELECT auth.uid())
  ));

DROP POLICY IF EXISTS "attribute_groups_select_policy" ON public.attribute_groups;
CREATE POLICY "attribute_groups_select_policy" ON public.attribute_groups
  FOR SELECT
  TO public
  USING (organization_id IN (
    SELECT attribute_groups.organization_id
    FROM profiles
    WHERE profiles.id = (SELECT auth.uid())
  ));

DROP POLICY IF EXISTS "mv_select" ON public.material_variations;
CREATE POLICY "mv_select" ON public.material_variations
  FOR SELECT
  TO public
  USING (organization_id IN (
    SELECT material_variations.organization_id
    FROM profiles
    WHERE profiles.id = (SELECT auth.uid())
  ));
