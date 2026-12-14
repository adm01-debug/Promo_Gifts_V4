-- ============================================================
-- REPLAY FIX: public.products.slug nunca nasceu de migration
-- ============================================================
-- Diagnostico (2026-12-15):
--   * public.products nasceu em 20250102000000_gifts_production.sql:32-55 sem `slug`;
--     nenhuma migration posterior faz `ALTER TABLE public.products ADD COLUMN slug`.
--   * A coluna existe em producao (dump docs/db/BACKUP_SCHEMA_ONLY_2026-12-13.sql e
--     baseline supabase/baseline/20261224200000_baseline_schema.sql:65598 como
--     `"slug" "text"`), aplicada out-of-band conforme docs/db/POLITICA_DDL.md.
--   * Dependencias posteriores na cadeia: analytics.mv_product_cards
--     (20260512000000_bootstrap_missing_application_schemas.sql:1099-1130) seleciona
--     p.slug, e 20260611131231_seo_search_vector_and_trigger.sql:11 cria
--     idx_products_slug_unique sobre products(slug).
--   * Efeito: todo replay em banco limpo aborta com
--     `column p.slug does not exist` (SQLSTATE 42703) ? foi o erro que derrubou o
--     Supabase Preview de toda PR que toca supabase/**.
-- Esta migration e no-op em producao (a coluna ja existe) e roda antes da matview.

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS slug text;

COMMENT ON COLUMN public.products.slug IS
  'Slug SEO do produto (nullable). Aplicada out-of-band em producao; recriada aqui para que a cadeia de migrations construa o schema real.';
