-- ============================================================
-- REPLAY FIX: colunas de public.products que nunca nasceram de migration
-- ============================================================
-- Resgate: a PR #5559 (copilot/fix-products-columns-replay-261217-0700) foi
-- fechada sem merge e esta migration nunca chegou a main. Reentregue aqui com
-- version nova (a 20261226080000 ja estava ocupada por outra migration).
-- Medido em Postgres 16 apos 20250102000000 + 20250103080000: products ficava
-- com 45 colunas e nenhuma migration da main criava slug/short_description/
-- sale_price/product_type/main_category_id/organization_id/is_stockout/
-- is_deleted/brand/supplier_reference/seo_score/schema_json/ai_title/ai_summary.
-- Diagnostico (2026-12-15):
--   * public.products nasceu em 20250102000000_gifts_production.sql:32-55 com um
--     conjunto reduzido de colunas; as versoes "completas" da tabela aparecem em
--     outros arquivos como `CREATE TABLE IF NOT EXISTS public.products (...)`, que
--     num banco limpo sao no-op depois da primeira criacao ? as colunas declaradas
--     nelas nunca nascem.
--   * Em producao as colunas existem: baseline
--     supabase/baseline/20261224200000_baseline_schema.sql:65598 e dump
--     docs/db/BACKUP_SCHEMA_ONLY_2026-12-13.sql. Foram aplicadas out-of-band
--     (docs/db/POLITICA_DDL.md).
--   * A cadeia seguinte depende delas:
--       - analytics.mv_product_cards (20260512000000_bootstrap_missing_application_schemas.sql:1099-1130)
--       - idx_products_slug_unique (20260611131231_seo_search_vector_and_trigger.sql:11)
--       - views de SEO (20260611130808_seo_recreate_views_v3.sql)
--   * Efeito: todo replay em banco limpo abortava com `column p.<x> does not exist`
--     (SQLSTATE 42703) ? foi o erro que derrubou o Supabase Preview de toda PR que
--     toca supabase/**.
-- Tipos e defaults abaixo repetem exatamente a definicao de producao do baseline.
-- Em producao esta migration e no-op (tudo ja existe); o valor dela e o replay.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS short_description character varying(500),
  ADD COLUMN IF NOT EXISTS sale_price numeric(10,2),
  ADD COLUMN IF NOT EXISTS product_type text DEFAULT 'product'::text,
  ADD COLUMN IF NOT EXISTS main_category_id uuid,
  ADD COLUMN IF NOT EXISTS organization_id uuid,
  ADD COLUMN IF NOT EXISTS primary_image_url text,
  ADD COLUMN IF NOT EXISTS is_featured boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_new boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_stockout boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_deleted boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS meta_title text,
  ADD COLUMN IF NOT EXISTS meta_description text,
  ADD COLUMN IF NOT EXISTS brand character varying(100),
  ADD COLUMN IF NOT EXISTS supplier_reference character varying(50),
  ADD COLUMN IF NOT EXISTS seo_score integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seo_last_audit_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS search_vector tsvector,
  ADD COLUMN IF NOT EXISTS schema_json jsonb,
  ADD COLUMN IF NOT EXISTS ai_title text,
  ADD COLUMN IF NOT EXISTS ai_summary text;

-- is_active separada: em producao e NOT NULL DEFAULT true (baseline:65605).
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true NOT NULL;

COMMENT ON COLUMN public.products.slug IS
  'Slug SEO do produto (nullable). Aplicada out-of-band em producao; recriada aqui para que a cadeia de migrations construa o schema real.';
