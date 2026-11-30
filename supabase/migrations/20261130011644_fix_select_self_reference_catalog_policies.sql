-- Migration: 20261130011644_fix_select_self_reference_catalog_policies
-- Corrige predicado tautologico nas policies de SELECT de 3 tabelas de catalogo.
--
-- Causa: qual era
--   organization_id IN (SELECT <tabela>.organization_id FROM profiles WHERE profiles.id = auth.uid())
-- O SELECT interno projeta a coluna da PROPRIA linha da tabela externa (no
-- "<tabela>.organization_id"), nao a organizacao do profile. Resultado: para
-- qualquer usuario autenticado com profile, o subselect sempre devolve o
-- organization_id da linha que esta sendo avaliada, tornando "IN (...)"
-- sempre verdadeiro. Qualquer authenticated le o catalogo de QUALQUER
-- organizacao (vazamento cross-tenant de leitura). Achado na auditoria
-- tecnica de 2026-11-28 (docs/AUDITORIA-TECNICA-2026-11-28.md:105).
--
-- As policies de INSERT/UPDATE/DELETE destas mesmas tabelas ja usam
-- is_org_owner_or_admin(organization_id) (correto, confirmado em produção em
-- 2026-11-30) -- so o SELECT ficou com o predicado antigo.
--
-- Fix: troca pelo helper ja usado para leitura por membro da org no mesmo
-- padrao de category_relationships/color_equivalences/color_nuances/
-- material_groups/tags/variation_types/variation_values:
--   user_belongs_to_org(organization_id)
--
-- material_types NAO entra aqui: sua policy de SELECT (material_types_public_read)
-- e "true" para {anon,authenticated} de proposito (catalogo publico), não usa
-- o predicado tautologico.
--
-- Rollback: supabase/rollbacks/20261130011644_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply (deve retornar 3 linhas, todas com qual = 'user_belongs_to_org(organization_id)'):
--   SELECT tablename, policyname, qual FROM pg_policies
--   WHERE policyname IN ('attribute_definitions_select_policy','attribute_groups_select_policy','mv_select');

DROP POLICY IF EXISTS "attribute_definitions_select_policy" ON public.attribute_definitions;
CREATE POLICY "attribute_definitions_select_policy" ON public.attribute_definitions
  FOR SELECT
  TO public
  USING (user_belongs_to_org(organization_id));

DROP POLICY IF EXISTS "attribute_groups_select_policy" ON public.attribute_groups;
CREATE POLICY "attribute_groups_select_policy" ON public.attribute_groups
  FOR SELECT
  TO public
  USING (user_belongs_to_org(organization_id));

DROP POLICY IF EXISTS "mv_select" ON public.material_variations;
CREATE POLICY "mv_select" ON public.material_variations
  FOR SELECT
  TO public
  USING (user_belongs_to_org(organization_id));
