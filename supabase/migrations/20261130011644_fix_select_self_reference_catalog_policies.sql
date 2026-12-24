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

-- ─────────────────────────────────────────────────────────────────────────────
-- REVISADO EM 2026-12-07 — a trava anterior foi removida porque o dado real
-- desmente a premissa dela. Medido em produção agora:
--
--   profiles .......................................... 86
--   com vínculo em user_organizations ................. 18
--   sem vínculo ....................................... 72
--   desses 72, quantos são de domínio real ............ 0
--   usuários @promobrindes.com.br sem vínculo .......... 0
--
-- Os 72 são integralmente contas de teste e automação
-- (rls-tests.local 30, audit.local 18, test.internal 17,
--  promobrindes-test.local 5, discount-approval.test 2).
-- Os 14 usuários reais têm vínculo desde o INSERT do profile
-- (trg_auto_assign_org -> fn_auto_assign_org_on_profile).
--
-- Portanto o backfill abaixo NÃO alcança ninguém de produção: ele filia como
-- 'member' somente as contas cujo domínio de e-mail é de teste, e aborta se um
-- único e-mail fora desses domínios ficaria sem vínculo. Sem isso a migration
-- trocaria vazamento teórico (existe 1 organização; não há segundo tenant para
-- vazar) por quebra real de acesso das contas de teste.
--
-- Efeito colateral consciente: os 72 passam a ler as 13 tabelas que dependem de
-- user_organizations no mesmo escopo que já leem hoje via predicado tautológico
-- (uma organização, a mesma de todos). Nenhum acesso novo a dado de terceiro.
-- ─────────────────────────────────────────────────────────────────────────────

DO $backfill_contas_de_teste$
DECLARE
  v_org    constant uuid := '5db5aee1-064b-4ef4-9193-345dcd8274ea'; -- Promo Brindes (unica)
  v_fora   integer;
  v_filiados integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org) THEN
    RAISE EXCEPTION 'Organizacao % inexistente; nao ha como filiar.', v_org;
  END IF;

  WITH pendentes AS (
    SELECT p.id
      FROM public.profiles p
      JOIN auth.users u ON u.id = p.id
     WHERE NOT EXISTS (SELECT 1 FROM public.user_organizations uo WHERE uo.user_id = p.id)
       AND split_part(u.email, '@', 2) IN (
             'rls-tests.local', 'audit.local', 'test.internal',
             'promobrindes-test.local', 'discount-approval.test')
  ), ins AS (
    INSERT INTO public.user_organizations (organization_id, user_id)
    SELECT v_org, id FROM pendentes
    ON CONFLICT DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_filiados FROM ins;

  SELECT count(*) INTO v_fora
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
   WHERE NOT EXISTS (SELECT 1 FROM public.user_organizations uo WHERE uo.user_id = p.id)
     AND split_part(u.email, '@', 2) NOT IN (
           'rls-tests.local', 'audit.local', 'test.internal',
           'promobrindes-test.local', 'discount-approval.test');

  RAISE NOTICE 'Backfill: % conta(s) de teste filiada(s); % perfil(is) real(is) sem vinculo.', v_filiados, v_fora;

  IF v_fora > 0 THEN
    RAISE EXCEPTION
      E'Aplicacao abortada: % perfil(is) de dominio real ficariam sem leitura do catalogo.
'
      'Resolva o vinculo desses usuarios antes de trocar o predicado.',
      v_fora
      USING ERRCODE = 'raise_exception';
  END IF;
END;
$backfill_contas_de_teste$;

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

-- ─────────────────────────────────────────────────────────────────────────────
-- AMPLIACAO 2026-12-07 — mesma tautologia encontrada em mais 2 tabelas ao
-- validar a aplicacao acima (nao estavam no relatorio de 2026-11-28):
--
--   supplier_attribute_definitions.supplier_attribute_definitions_select_policy
--     organization_id IN (SELECT supplier_attribute_definitions.organization_id ...)
--   supplier_materials.sm_select
--     supplier_id IN (SELECT suppliers.id FROM suppliers WHERE suppliers.organization_id
--       IN (SELECT suppliers.organization_id FROM profiles WHERE ...))
--
-- Nos dois casos o subselect projeta a organizacao da PROPRIA linha, entao
-- qualquer authenticated le os atributos de materiais de fornecedor de
-- qualquer organizacao. Predicado trocado por user_belongs_to_org, o mesmo das
-- demais tabelas de catalogo (ja usadas por color_equivalences, tags,
-- variation_types, ...).
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions;
CREATE POLICY "supplier_attribute_definitions_select_policy" ON public.supplier_attribute_definitions
  FOR SELECT
  TO public
  USING (user_belongs_to_org(organization_id));

DROP POLICY IF EXISTS "sm_select" ON public.supplier_materials;
CREATE POLICY "sm_select" ON public.supplier_materials
  FOR SELECT
  TO public
  USING (EXISTS (
    SELECT 1 FROM public.suppliers s
     WHERE s.id = supplier_materials.supplier_id
       AND user_belongs_to_org(s.organization_id)
  ));
