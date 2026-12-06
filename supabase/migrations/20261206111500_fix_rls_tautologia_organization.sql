-- ACH-013 — corrige a tautologia de RLS em 5 tabelas de catalogo.
--
-- Bug: a migration 20261022100010_perf_rls_auth_uid_wrapper.sql reescreveu as
-- policies de SELECT com a subquery lendo a coluna da TABELA EXTERNA:
--     organization_id IN (SELECT <tabela>.organization_id FROM profiles WHERE ...)
-- Isso e X IN (X): a policy e sempre verdadeira para qualquer usuario que tenha
-- perfil, e o escopo por organizacao nunca foi aplicado. As policies tambem
-- ficaram sem clausula TO, ou seja, valem para PUBLIC (anon incluido); hoje o
-- anon nao tem GRANT de SELECT nessas tabelas, por isso nao houve exposicao
-- publica, mas a policy nao e quem barra.
--
-- Pre-requisito do fix: 72 dos 86 perfis estao com organization_id NULL (todos
-- internos: 80 sales + 6 admin, uma unica organizacao). Com a policy correta,
-- NULL IN (...) devolve NULL e esses 72 usuarios perderiam a leitura. Por isso
-- a etapa 1 preenche organization_id da unica organizacao existente, com copia
-- em public._bkp_profiles_org_20261206 para rollback.
BEGIN;

-- ── Etapa 1: backfill de profiles.organization_id ────────────────────────────
DO $$
DECLARE
  v_orgs integer;
  v_org  uuid;
BEGIN
  SELECT count(*) INTO v_orgs FROM public.organizations;
  IF v_orgs <> 1 THEN
    RAISE EXCEPTION 'ACH-013: esperava exatamente 1 organizacao, encontrei %. Backfill abortado.', v_orgs;
  END IF;
  SELECT id INTO v_org FROM public.organizations;

  -- soft-delete-exempt: copia pontual de (id, organization_id) antes do backfill,
  -- usada so pelo rollback 20261206111500_rollback.sql. Append-only, sem ciclo de vida.
  CREATE TABLE IF NOT EXISTS public._bkp_profiles_org_20261206 (
    id uuid PRIMARY KEY,
    organization_id uuid
  );

  INSERT INTO public._bkp_profiles_org_20261206 (id, organization_id)
  SELECT p.id, p.organization_id
  FROM public.profiles p
  WHERE p.organization_id IS NULL
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.profiles
  SET organization_id = v_org
  WHERE organization_id IS NULL;
END
$$;

-- ── Etapa 2: policies de SELECT sem tautologia e restritas a authenticated ───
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

DROP POLICY IF EXISTS mv_select ON public.material_variations;
CREATE POLICY mv_select
  ON public.material_variations
  FOR SELECT
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS supplier_attribute_definitions_select_policy ON public.supplier_attribute_definitions;
CREATE POLICY supplier_attribute_definitions_select_policy
  ON public.supplier_attribute_definitions
  FOR SELECT
  TO authenticated
  USING (
    organization_id IN (
      SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS sm_select ON public.supplier_materials;
CREATE POLICY sm_select
  ON public.supplier_materials
  FOR SELECT
  TO authenticated
  USING (
    supplier_id IN (
      SELECT s.id
      FROM public.suppliers s
      WHERE s.organization_id IN (
        SELECT pr.organization_id FROM public.profiles pr WHERE pr.id = (SELECT auth.uid())
      )
    )
  );

COMMIT;
