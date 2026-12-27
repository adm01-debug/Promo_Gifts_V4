-- Migration: 20261208200000_magic_up_leitura_por_supervisor
-- P1 (L140 de docs/pendencias/_p1-revalidado-2026-12-02.md) -- o coordenador
-- nao ve os mockups e as geracoes de Magic Up da equipe: as 6 tabelas
-- `magic_up_*` tinham exclusivamente policies "own" para authenticated, sem
-- nenhum caminho de supervisao. `generated_mockups` so abria para
-- `is_admin_or_above`, e `quotes` ja usa `is_coord_or_above`.
--
-- O enum `public.app_role` e o helper `public.is_coord_or_above(uuid)` JA
-- existem em producao (o helper delega para `is_supervisor_or_above`, o mesmo
-- predicado da migration 20261129010000 de mockup-assets). Nada de papel novo:
-- esta migration so acrescenta o caminho de SELECT para supervisor+.
--
-- Escopo deliberadamente restrito a SELECT: escrita continua por dono. Liberar
-- UPDATE/DELETE daria a supervisao poder de alterar arte de outro vendedor.
--
-- Rollback: supabase/rollbacks/20261208200000_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply (deve retornar 7 linhas, todas com o predicado do
-- supervisor no qual):
--   SELECT tablename, policyname FROM pg_policies
--   WHERE schemaname='public' AND policyname LIKE '%coordinator read%'
--   ORDER BY 1;

DROP POLICY IF EXISTS "brand_kits_coordinator read" ON public.magic_up_brand_kits;
CREATE POLICY "brand_kits_coordinator read" ON public.magic_up_brand_kits
  FOR SELECT TO authenticated
  USING (public.is_coord_or_above(auth.uid()));

DROP POLICY IF EXISTS "campaigns_coordinator read" ON public.magic_up_campaigns;
CREATE POLICY "campaigns_coordinator read" ON public.magic_up_campaigns
  FOR SELECT TO authenticated
  USING (public.is_coord_or_above(auth.uid()));

DO $g$ BEGIN
  IF to_regclass('public.magic_up_comments') IS NULL THEN
    RAISE NOTICE 'magic_up_comments ausente ? policy pulada';
  ELSE
    EXECUTE $q$DROP POLICY IF EXISTS "comments_coordinator read" ON public.magic_up_comments$q$;
    EXECUTE $q$CREATE POLICY "comments_coordinator read" ON public.magic_up_comments FOR SELECT TO authenticated USING (public.is_coord_or_above(auth.uid()))$q$;
  END IF;
END $g$;

DROP POLICY IF EXISTS "generations_coordinator read" ON public.magic_up_generations;
CREATE POLICY "generations_coordinator read" ON public.magic_up_generations
  FOR SELECT TO authenticated
  USING (public.is_coord_or_above(auth.uid()));

DO $g$ BEGIN
  IF to_regclass('public.magic_up_public_shares') IS NULL THEN
    RAISE NOTICE 'magic_up_public_shares ausente ? policy pulada';
  ELSE
    EXECUTE $q$DROP POLICY IF EXISTS "public_shares_coordinator read" ON public.magic_up_public_shares$q$;
    EXECUTE $q$CREATE POLICY "public_shares_coordinator read" ON public.magic_up_public_shares FOR SELECT TO authenticated USING (public.is_coord_or_above(auth.uid()))$q$;
  END IF;
END $g$;

DROP POLICY IF EXISTS "reactions_coordinator read" ON public.magic_up_reactions;
CREATE POLICY "reactions_coordinator read" ON public.magic_up_reactions
  FOR SELECT TO authenticated
  USING (public.is_coord_or_above(auth.uid()));

-- generated_mockups fica no mesmo nivel: hoje so `is_admin_or_above` abre a
-- leitura de mockup de outro vendedor, e coordenador nao e admin.
DROP POLICY IF EXISTS "generated_mockups_coordinator read" ON public.generated_mockups;
CREATE POLICY "generated_mockups_coordinator read" ON public.generated_mockups
  FOR SELECT TO authenticated
  USING (public.is_coord_or_above(auth.uid()));
