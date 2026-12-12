-- Migration: 20261209040003_product_faqs_policies_admin
-- Rollback: supabase/rollbacks/20261209040003_rollback.sql
--
-- Causa (medida em produção, 2026-12-09):
--   `product_faqs` (FAQ por produto/categoria/geral, base do schema FAQPage e do bônus de
--   `calculate_seo_score`) tem só 6 linhas porque não há tela e, no banco, só existe a policy de leitura
--   `product_faqs_public_read` (is_active = true). `authenticated` tem GRANT de escrita na tabela, mas
--   NENHUMA policy de INSERT/UPDATE/DELETE: o cadastro pela tela seria negado pela RLS.
--
-- Correção: policies de INSERT/UPDATE só para admin+ (is_admin_or_above) para a tela /admin/faqs.
--   A leitura do admin (inclusive FAQs inativas, para poder reativar) vem de uma policy SELECT adicional
--   só para admin+; a leitura pública continua restrita a is_active = true. Sem GRANT para anon: a PDP
--   fica atrás de login e `authenticated` já lê.

DROP POLICY IF EXISTS product_faqs_admin_select ON public.product_faqs;
CREATE POLICY product_faqs_admin_select
  ON public.product_faqs
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS product_faqs_admin_insert ON public.product_faqs;
CREATE POLICY product_faqs_admin_insert
  ON public.product_faqs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS product_faqs_admin_update ON public.product_faqs;
CREATE POLICY product_faqs_admin_update
  ON public.product_faqs
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

-- Sem policy de DELETE de propósito: a tela desativa a FAQ (is_active = false) em vez de apagar.
