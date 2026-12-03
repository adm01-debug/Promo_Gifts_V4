-- Migration: 20261201010041_price_history_anon_column_grant
-- Histórico de preços no catálogo público: faz a leitura anônima funcionar e
-- reduz o que o anon enxerga.
--
-- DIAGNÓSTICO (produção doufsxqlfjyuvxuezpln, 2026-12-01, após 20261201000849):
--   1. anon recebe 42501 "permission denied for table user_roles" ao ler
--      price_history: a policy admin_read_price_history é TO public, então é
--      avaliada também para anon e chama has_role() (SECURITY INVOKER), que lê
--      user_roles — tabela sem GRANT para anon. O gráfico do PDP não carrega
--      para visitante sem login.
--   2. anon tem SELECT de tabela inteira (9 colunas, inclusive old_values,
--      change_reason e changed_by), mais do que o front usa.
--
-- FIX:
--   A. admin_read_price_history passa a valer só para authenticated (anon nunca
--      é admin); a regra de quem lê o quê não muda para usuário logado.
--   B. anon troca o SELECT de tabela por SELECT só nas colunas que o front lê
--      (usePriceHistory, PriceSparkline, HistoricalPriceOverlay): variant_id,
--      change_type, new_values, changed_at.
--   C. anon perde o SELECT em v_price_history_safe (security_invoker; o front
--      não usa a view e ela exigiria colunas que anon não tem mais).
--   A RLS catalog_read_price_history (só change_type = 'manual_adjustment',
--   JSON sem custo) continua valendo.
--
-- Rollback: supabase/rollbacks/20261201010041_rollback.sql
-- approved-by: adm01-debug

ALTER POLICY "admin_read_price_history" ON public.price_history TO authenticated;

REVOKE SELECT ON TABLE public.price_history FROM anon;
GRANT SELECT (variant_id, change_type, new_values, changed_at) ON TABLE public.price_history TO anon;

REVOKE SELECT ON TABLE public.v_price_history_safe FROM anon;
