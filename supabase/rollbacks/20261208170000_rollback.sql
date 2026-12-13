-- Rollback: 20261208170000_policies_select_catalogo_por_organizacao
-- ATENCAO: devolve o texto anterior (baseline 20261205023000), que e auto-referente e libera a
-- leitura entre organizacoes. Use so se a policy nova bloquear leitura legitima.

DROP POLICY IF EXISTS "sm_select" ON public.supplier_materials;
CREATE POLICY "sm_select" ON public.supplier_materials
  FOR SELECT
  USING (supplier_id IN (SELECT suppliers.id FROM public.suppliers
                          WHERE suppliers.organization_id IN (SELECT suppliers.organization_id FROM public.profiles
                                                               WHERE profiles.id = (SELECT (SELECT auth.uid() AS uid) AS uid))));

DROP POLICY IF EXISTS "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions;
CREATE POLICY "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions
  FOR SELECT
  USING (organization_id IN (SELECT supplier_attribute_definitions.organization_id FROM public.profiles
                              WHERE profiles.id = (SELECT (SELECT auth.uid() AS uid) AS uid)));
