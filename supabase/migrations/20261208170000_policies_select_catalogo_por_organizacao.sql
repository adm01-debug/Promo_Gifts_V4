-- Migration: 20261208170000_policies_select_catalogo_por_organizacao
-- Rollback: supabase/rollbacks/20261208170000_rollback.sql
--
-- Descreve no repositorio 2 policies que ja estao em producao desde 07/12/2026 (aplicadas fora
-- do fluxo junto com a PR #4569, "AMPLIACAO 2026-12-07"). As versoes anteriores eram
-- auto-referentes (comparavam a coluna da propria linha consigo mesma via profiles) e liberavam a
-- leitura entre organizacoes. O texto abaixo e o mesmo do snapshot de producao 2026-W50.
-- Sem backfill de dados aqui: a filiacao de contas em user_organizations feita naquele dia ja esta
-- em producao e nao e repetida.

DROP POLICY IF EXISTS "sm_select" ON public.supplier_materials;
CREATE POLICY "sm_select" ON public.supplier_materials
  FOR SELECT
  USING (EXISTS (SELECT 1
                   FROM public.suppliers s
                  WHERE s.id = supplier_materials.supplier_id
                    AND public.user_belongs_to_org(s.organization_id)));

DROP POLICY IF EXISTS "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions;
CREATE POLICY "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions
  FOR SELECT
  USING (public.user_belongs_to_org(organization_id));
