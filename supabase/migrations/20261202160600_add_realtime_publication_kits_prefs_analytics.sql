-- Migration: 20261202160600_add_realtime_publication_kits_prefs_analytics
-- Coloca em `supabase_realtime` as 4 tabelas que o front já assina por
-- postgres_changes e que não estão na publicação: o canal conecta
-- (SUBSCRIBED) e nunca entrega evento, então a tela nunca atualiza sozinha
-- (ver o comentário "etapa 088 / ACH-035" em
-- src/hooks/kit-builder/useKitCollaboration.ts:139-142).
--
-- Medido em produção (doufsxqlfjyuvxuezpln) em 2026-12-02: pg_publication_tables
-- de supabase_realtime = 9 tabelas (device_login_notifications,
-- discount_approval_requests, login_attempts, notifications, order_items,
-- orders, quote_items, quotes, workspace_notifications). Nenhuma destas:
--   custom_kits                   → src/hooks/kit-builder/useCustomKitsRealtime.ts:30
--   user_notification_preferences → src/services/notificationPreferenceService.ts:72
--   product_views                 → src/components/intelligence/RealtimeBadge.tsx:21
--   search_analytics              → src/components/intelligence/RealtimeBadge.tsx:22-26
--
-- Por que é seguro: as 4 têm RLS habilitado (relrowsecurity=true) com policy
-- de SELECT restritiva (own/coord, own/admin, admin-ou-seller,
-- is_manager_or_admin) e o Realtime aplica essas policies por assinante em
-- INSERT/UPDATE; nenhuma tem coluna de segredo. Todas têm PRIMARY KEY, então a
-- replica identity default (relreplident='d') basta — não altero replica
-- identity, FULL só colocaria a linha antiga inteira no payload.
--
-- FORA desta migration de propósito (decisão do dono, não do agente):
--   kit_comments — public.check_hardening_status(),
--   public.notify_hardening_regression() e public.snapshot_hardening_status()
--   contam kit_comments (com discount_approval_requests e kit_variants) como
--   "tabela sensível em realtime"; adicioná-la zera o item "Realtime isolado"
--   do card de hardening e notifica todo admin de "regressão".
--   integration_credentials — tem `secret_value` em texto puro (17 de 21
--   linhas preenchidas) e postgres_changes não filtra coluna: todo
--   INSERT/UPDATE mandaria o segredo no payload.
--
-- Idempotente: o replay do shadow (scripts/drift-baseline.mjs) refaz
-- 20260621220000, que também adiciona tabela à publicação, e ALTER PUBLICATION
-- ADD falha se a tabela já for membro.
--
-- Rollback: supabase/rollbacks/20261202160600_rollback.sql

DO $$
DECLARE
  _tbl text;
BEGIN
  FOREACH _tbl IN ARRAY ARRAY[
    'custom_kits',
    'user_notification_preferences',
    'product_views',
    'search_analytics'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = _tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', _tbl);
    END IF;
  END LOOP;
END $$;
