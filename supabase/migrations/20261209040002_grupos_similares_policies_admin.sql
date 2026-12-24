-- Migration: 20261209040002_grupos_similares_policies_admin
-- Rollback: supabase/rollbacks/20261209040002_rollback.sql
--
-- Causa (medida em produção, 2026-12-09):
--   `product_similarity_groups` (266 grupos) e `product_similarity_group_members` (6.986 linhas) são a fonte
--   curada das relações 'similar' mostradas na página do produto (triggers geram `product_relationships`),
--   mas só existe policy de SELECT (`psg_public_read`, `psgm_public_read`). O dono não consegue desativar
--   um grupo errado, tirar um produto do grupo, marcar o produto de referência nem incluir um produto à mão.
--
-- Correção: policies de escrita só para admin+ (is_admin_or_above) para a tela /admin/grupos-similares:
--   * grupos: UPDATE (ativar/desativar; o trigger trg_toggle_group_similarity_pairs recalcula os pares);
--   * membros: INSERT (match_source = 'manual'; trg_validate_member_supplier fixa o fornecedor real do
--     produto), UPDATE (is_reference_product) e DELETE (trg_remove_similarity_on_member_delete remove pares).
--   Sem DELETE de grupo e sem INSERT de grupo pela tela (grupo nasce do gerador).
--   Os GRANTs de tabela para authenticated já existem em produção; só as policies faltam.
--
-- Não incluído de propósito: botão "Reagrupar" e cron de fn_auto_similarity_groups_v3. A v3 agrupa por
-- supplier_type + material (não por capacidade) e cria um grupo novo a cada rodada com os produtos ainda
-- sem grupo; agendá-la é decisão de negócio do dono.

DROP POLICY IF EXISTS psg_admin_update ON public.product_similarity_groups;
CREATE POLICY psg_admin_update
  ON public.product_similarity_groups
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS psgm_admin_insert ON public.product_similarity_group_members;
CREATE POLICY psgm_admin_insert
  ON public.product_similarity_group_members
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS psgm_admin_update ON public.product_similarity_group_members;
CREATE POLICY psgm_admin_update
  ON public.product_similarity_group_members
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS psgm_admin_delete ON public.product_similarity_group_members;
CREATE POLICY psgm_admin_delete
  ON public.product_similarity_group_members
  FOR DELETE
  TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));
