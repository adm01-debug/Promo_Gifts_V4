-- Migration: 20261204233000_revoke_anon_write_grants_public
-- Rollback: supabase/rollbacks/20261204233000_rollback.sql
--
-- Fecha o P1 "anon com escrita em tabelas de public" (docs/SCHEMA_REFERENCE.md §8.5,
-- esperado: 0). Medido ao vivo em producao (doufsxqlfjyuvxuezpln) em 2026-12-04,
-- 56 tabelas tinham INSERT/UPDATE/DELETE para o papel `anon`:
--
--   anon=awdxtm/postgres   (escrita SEM select — o padrao de um grant de tabela
--                           emitido pelo assistente do Supabase em 23/11/2026,
--                           a janela de DDL que docs/INCIDENTE_2026-10-13_BASELINE.md
--                           ja alertava)
--
-- O gate `scripts/check-anon-write-grants.mjs` (job E22 do supabase-linter-gate)
-- esta vermelho na main desde 2026-11-24 exatamente por isso.
--
-- Por que revogar e seguro (verificado, nao suposto):
--
--   1. Os 56 grants sao `awd` SEM `r`. Nenhuma dessas 56 tabelas esta entre as
--      25 que `anon` pode SELECT, entao nenhum fluxo publico de leitura depende
--      deles.
--   2. As 7 tabelas com policy PERMISSIVA de escrita para `anon`
--      (analytics_events, catalog_analytics, favorite_item_reactions,
--      frontend_telemetry, kill_switch_hits, product_views, search_analytics)
--      sao todas INSERT-only. Revogar UPDATE/DELETE nao as afeta. O INSERT e
--      reconcedido logo abaixo, tabela a tabela, para manter o comportamento
--      atual sem reabrir escrita ampla.
--   3. As demais 49 tabelas so tem policy RESTRICTIVE (`permissive = false`,
--      USING false) ou policy cujo predicado exige `auth.uid() = user_id`.
--      `auth.uid()` e NULL para `anon`, portanto a escrita ja era negada pela
--      RLS — o GRANT sobrava. Zero mudanca de comportamento.
--   4. `authenticated` NAO e tocado: continua com `arwdxtm` e suas policies.
--      Nenhuma migration do repo escreve nessas tabelas com a chave anonima;
--      toda escrita do app roda em sessao autenticada.
--
-- Nota: o padrao do Supabase re-emite GRANTs quando o schema recebe DDL pelo
-- assistente. Se o numero voltar a subir, o gate acusa de novo — e o certo e
-- revogar por migration, como aqui, nunca adicionar entrada na allowlist (que
-- e deliberadamente vazia).

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE
    public.ai_function_routing,
    public.ai_models,
    public.ai_providers,
    public.analytics_events,
    public.asia_image_import_queue,
    public.asia_upload_mapping,
    public.attribute_definitions,
    public.attribute_groups,
    public.catalog_analytics,
    public.cnpj_backfill_audit,
    public.collection_item_reactions,
    public.collection_items_trash,
    public.commemorative_date_colors,
    public.commemorative_date_exclusions,
    public.commemorative_dates,
    public.company_email_patterns,
    public.comparison_reactions,
    public.edge_rate_limits,
    public.enriched_contacts,
    public.enrichment_log,
    public.favorite_item_reactions,
    public.frontend_telemetry,
    public.ingestion_run_log,
    public.kill_switch_hits,
    public.mockup_credits,
    public.mockup_prompt_configs,
    public.mockup_prompt_history,
    public.mockup_templates,
    public.notification_templates,
    public.notifications,
    public.ops_grant_audit,
    public.order_items,
    public.orders,
    public.organization_members,
    public.ownership_audit_reports,
    public.permissions,
    public.pipeline_control,
    public.pipeline_health_log,
    public.pipeline_known_issues,
    public.pipeline_run_log,
    public.product_views,
    public.saved_filters,
    public.search_analytics,
    public.supplier_customization_options_raw,
    public.user_comparisons,
    public.user_favorites,
    public.user_filter_presets,
    public.user_known_devices,
    public.user_notification_preferences,
    public.user_onboarding,
    public.user_organizations,
    public.user_preferences,
    public.user_search_history,
    public.variant_commemorative_dates,
    public.video_variant_links,
    public.webhook_deliveries
  FROM anon;

-- Telemetria publica: o INSERT era legitimo (policy dedicada para `anon`).
-- Reconcedido nominalmente para nao depender de "tudo menos X".
GRANT INSERT ON TABLE
    public.analytics_events,
    public.catalog_analytics,
    public.favorite_item_reactions,
    public.frontend_telemetry,
    public.kill_switch_hits,
    public.product_views,
    public.search_analytics
  TO anon;

