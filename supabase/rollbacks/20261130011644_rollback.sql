-- Rollback: 20261130011644_fix_select_self_reference_catalog_policies
--
-- Restaura o predicado tautologico original nas 5 policies. ATENCAO: isso
-- reintroduz a leitura irrestrita de catalogo por qualquer authenticated.
-- Use apenas se a troca causar perda de leitura inesperada.
--
-- O backfill de user_organizations NAO e revertido: os vinculos criados sao
-- os das contas de teste que a migration filiou, e remove-los devolveria
-- essas contas ao mesmo estado de "le tudo" via predicado antigo.

BEGIN;

DROP POLICY IF EXISTS "attribute_definitions_select_policy" ON public.attribute_definitions;
CREATE POLICY "attribute_definitions_select_policy" ON public.attribute_definitions
  FOR SELECT TO public
  USING (organization_id IN (
    SELECT attribute_definitions.organization_id FROM public.profiles
     WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "attribute_groups_select_policy" ON public.attribute_groups;
CREATE POLICY "attribute_groups_select_policy" ON public.attribute_groups
  FOR SELECT TO public
  USING (organization_id IN (
    SELECT attribute_groups.organization_id FROM public.profiles
     WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "mv_select" ON public.material_variations;
CREATE POLICY "mv_select" ON public.material_variations
  FOR SELECT TO public
  USING (organization_id IN (
    SELECT material_variations.organization_id FROM public.profiles
     WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions;
CREATE POLICY "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions
  FOR SELECT TO public
  USING (organization_id IN (
    SELECT supplier_attribute_definitions.organization_id FROM public.profiles
     WHERE profiles.id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "sm_select" ON public.supplier_materials;
CREATE POLICY "sm_select" ON public.supplier_materials
  FOR SELECT TO public
  USING (supplier_id IN (
    SELECT suppliers.id FROM public.suppliers
     WHERE suppliers.organization_id IN (
       SELECT suppliers.organization_id FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid()))));

COMMIT;
