-- Rollback: 20261204233000_revoke_anon_write_grants_public
-- Restaura o estado de 2026-12-04: escrita de `anon` (`awd`, sem `read`) nas 56
-- tabelas de public listadas na migration. Use SO se algo depender desse grant.
-- Sem efeito em dados: REVOKE/GRANT nao alteram linhas.

GRANT INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE
    public.ai_function_routing, public.ai_models, public.ai_providers,
    public.analytics_events, public.asia_image_import_queue, public.asia_upload_mapping,
    public.attribute_definitions, public.attribute_groups, public.catalog_analytics,
    public.cnpj_backfill_audit, public.collection_item_reactions, public.collection_items_trash,
    public.commemorative_date_colors, public.commemorative_date_exclusions,
    public.commemorative_dates, public.company_email_patterns, public.comparison_reactions,
    public.edge_rate_limits, public.enriched_contacts, public.enrichment_log,
    public.favorite_item_reactions, public.frontend_telemetry, public.ingestion_run_log,
    public.kill_switch_hits, public.mockup_credits, public.mockup_prompt_configs,
    public.mockup_prompt_history, public.mockup_templates, public.notification_templates,
    public.notifications, public.ops_grant_audit, public.order_items, public.orders,
    public.organization_members, public.ownership_audit_reports, public.permissions,
    public.pipeline_control, public.pipeline_health_log, public.pipeline_known_issues,
    public.pipeline_run_log, public.product_views, public.saved_filters,
    public.search_analytics, public.supplier_customization_options_raw,
    public.user_comparisons, public.user_favorites, public.user_filter_presets,
    public.user_known_devices, public.user_notification_preferences, public.user_onboarding,
    public.user_organizations, public.user_preferences, public.user_search_history,
    public.variant_commemorative_dates, public.video_variant_links, public.webhook_deliveries
  TO anon;