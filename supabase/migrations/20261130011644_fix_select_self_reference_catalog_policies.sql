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
-- TRAVA DE SEGURANÇA ACRESCENTADA EM 2026-12-02 — LEIA ANTES DE APLICAR
--
-- Esta migration, aplicada com o estado de dados de hoje, TIRA a leitura de
-- catálogo de 72 dos 86 usuários. Eu (sessão de 2026-12-02) a tinha resgatado
-- da PR #4252 olhando só o SQL, sem olhar o dado — erro meu. O dono havia
-- fechado a #4252 em 2026-12-01 exatamente por isso.
--
-- Medido em produção (doufsxqlfjyuvxuezpln) em 2026-12-02:
--   profiles ....................................... 86
--   com vínculo em user_organizations ............... 18  (72 fora)
--   com profiles.organization_id preenchido ......... 14  (72 nulos)
--   organizações ..................................... 1
--
-- Ou seja: OS DOIS predicados candidatos quebram os mesmos 72 usuários. A
-- policy tautológica é o único motivo pelo qual eles leem o catálogo hoje —
-- justamente porque é tautológica, todos veem tudo. Isto não é problema de
-- SQL: é problema de dado. Há uma organização e 72 de 86 usuários sem vínculo
-- nenhum com ela.
--
-- E o backfill NÃO é decisão de quem escreve a migration: 37 policies em 13
-- tabelas leem user_organizations (medido), então inserir 72 filiações
-- alargaria acesso muito além destas 3 tabelas de catálogo.
--
-- Por isso o bloco abaixo ABORTA a aplicação enquanto o dado não for
-- resolvido. Não é comentário: é precondição executável. No dia em que o
-- vínculo existir, ela deixa passar sozinha, sem precisar editar nada.
-- ─────────────────────────────────────────────────────────────────────────────

DO $trava_regressao_de_acesso$
DECLARE
  v_profiles integer;
  v_com_vinculo integer;
  v_sem_vinculo integer;
BEGIN
  SELECT count(*) INTO v_profiles FROM public.profiles;
  SELECT count(*) INTO v_com_vinculo
    FROM public.profiles p
   WHERE EXISTS (SELECT 1 FROM public.user_organizations uo WHERE uo.user_id = p.user_id);
  v_sem_vinculo := v_profiles - v_com_vinculo;

  IF v_sem_vinculo > 0 THEN
    RAISE EXCEPTION
      E'Aplicação abortada para não causar regressão de acesso.\n'
      '% de % perfis NÃO têm vínculo em user_organizations, e o predicado novo '
      '(user_belongs_to_org) depende dele: eles perderiam a leitura de '
      'attribute_definitions, attribute_groups e material_variations.\n'
      'Resolva o vínculo primeiro (decisão do dono: 37 policies em 13 tabelas leem '
      'user_organizations, então filiar usuário alarga acesso além destas 3 tabelas) '
      'e só depois aplique esta migration. Nada foi alterado.',
      v_sem_vinculo, v_profiles
      USING ERRCODE = 'raise_exception';
  END IF;
END;
$trava_regressao_de_acesso$;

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
