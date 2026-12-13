-- ACH-013 (residual): corrige a tautologia de RLS em attribute_definitions e attribute_groups.
-- Rollback: supabase/rollbacks/20261224160000_rollback.sql
--
-- Estado medido em producao em 2026-12-13: as 8 policies (4 por tabela) continuam com a
-- subquery lendo a coluna da TABELA EXTERNA:
--     organization_id IN (SELECT attribute_definitions.organization_id FROM profiles WHERE profiles.id = auth.uid())
-- Como o argumento IN e a propria coluna da linha, o predicado e `X IN (X)` para qualquer
-- usuario que tenha perfil: a policy sempre passa e o escopo por organizacao nunca e aplicado.
-- As migrations que tentaram corrigir isso (20261130011644, 20261206111500) estao registradas
-- em supabase_migrations.schema_migrations, mas o texto das policies voltou ao formato antigo
-- (a de material_variations, essa sim, ficou correta e nao e tocada aqui).
--
-- Risco hoje: 1 organizacao e 86 perfis, todos com organization_id preenchido -> nenhuma
-- linha ficaria inacessivel com a policy correta. Risco latente: com uma segunda organizacao,
-- qualquer usuario autenticado passa a ler, inserir e excluir atributos de outra organizacao.
--
-- Sem backfill: nenhum perfil esta com organization_id NULL (medido em 13/12). A guarda no fim
-- aborta se alguma policy ainda citar a coluna da propria tabela dentro da subquery.

BEGIN;

DROP POLICY IF EXISTS attribute_definitions_select_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_select_policy
  ON public.attribute_definitions
  FOR SELECT
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS attribute_definitions_insert_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_insert_policy
  ON public.attribute_definitions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS attribute_definitions_update_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_update_policy
  ON public.attribute_definitions
  FOR UPDATE
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  )
  WITH CHECK (public.is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS attribute_definitions_delete_policy ON public.attribute_definitions;
CREATE POLICY attribute_definitions_delete_policy
  ON public.attribute_definitions
  FOR DELETE
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS attribute_groups_select_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_select_policy
  ON public.attribute_groups
  FOR SELECT
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS attribute_groups_insert_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_insert_policy
  ON public.attribute_groups
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS attribute_groups_update_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_update_policy
  ON public.attribute_groups
  FOR UPDATE
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  )
  WITH CHECK (public.is_org_owner_or_admin(organization_id));

DROP POLICY IF EXISTS attribute_groups_delete_policy ON public.attribute_groups;
CREATE POLICY attribute_groups_delete_policy
  ON public.attribute_groups
  FOR DELETE
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

-- Guarda: nenhuma policy destas duas tabelas pode voltar a citar a coluna da propria tabela
-- dentro da subquery de organization_id.
DO $guard$
DECLARE
  v_ruins integer;
BEGIN
  SELECT count(*) INTO v_ruins
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('attribute_definitions', 'attribute_groups')
    AND (COALESCE(qual, '') ~ '(attribute_definitions|attribute_groups)\.organization_id'
         OR COALESCE(with_check, '') ~ '(attribute_definitions|attribute_groups)\.organization_id');

  IF v_ruins > 0 THEN
    RAISE EXCEPTION 'rls-tautologia: % policy(ies) de atributo ainda apontam para a coluna da propria tabela', v_ruins;
  END IF;

  IF (SELECT count(*) FROM public.profiles WHERE organization_id IS NULL) > 0 THEN
    RAISE NOTICE 'rls-tautologia: ha perfis sem organization_id; eles deixam de ler atributos (policy por organizacao)';
  END IF;
END
$guard$;

COMMIT;