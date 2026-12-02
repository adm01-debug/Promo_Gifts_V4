-- Rollback de 20261130011644_fix_select_self_reference_catalog_policies
-- Restaura o predicado anterior (tautologico) exatamente como estava em produção.
-- NAO usar em condições normais -- reintroduz o vazamento cross-tenant de leitura
-- descrito na migration. Só para reverter em caso de regressão funcional.
--
-- O `(SELECT (SELECT auth.uid()))` aninhado NAO é redundância acidental: é o que
-- reproduz o texto vivo. `pg_policies.qual` em produção (lido em 2026-12-02) é
--
--   (organization_id IN ( SELECT <tabela>.organization_id
--      FROM profiles
--     WHERE (profiles.id = ( SELECT ( SELECT auth.uid() AS uid) AS uid))))
--
-- com DOIS níveis de SELECT, e é essa string que está assinada em
-- `.security/policies-baseline.json`. `scripts/check-policies-baseline.mjs`
-- compara o texto sem normalizar, então um rollback escrito com um nível só
-- restauraria o comportamento certo e ainda assim faria o gate reportar
-- "3 policies ALTERADAS" — drift falso que o operador não distingue de drift
-- real. Corrigido em 2026-12-02 após a revisão adversarial apontar a diferença.

DROP POLICY IF EXISTS "attribute_definitions_select_policy" ON public.attribute_definitions;
CREATE POLICY "attribute_definitions_select_policy" ON public.attribute_definitions
  FOR SELECT
  TO public
  USING (organization_id IN (
    SELECT attribute_definitions.organization_id
    FROM profiles
    WHERE profiles.id = (SELECT (SELECT auth.uid()))
  ));

DROP POLICY IF EXISTS "attribute_groups_select_policy" ON public.attribute_groups;
CREATE POLICY "attribute_groups_select_policy" ON public.attribute_groups
  FOR SELECT
  TO public
  USING (organization_id IN (
    SELECT attribute_groups.organization_id
    FROM profiles
    WHERE profiles.id = (SELECT (SELECT auth.uid()))
  ));

DROP POLICY IF EXISTS "mv_select" ON public.material_variations;
CREATE POLICY "mv_select" ON public.material_variations
  FOR SELECT
  TO public
  USING (organization_id IN (
    SELECT material_variations.organization_id
    FROM profiles
    WHERE profiles.id = (SELECT (SELECT auth.uid()))
  ));
