-- Rollback de 20261227160000_align_products_columns_replay.sql
--
-- ATENCAO: em producao esta migration e NO-OP - as 21 colunas ja existem desde o
-- baseline (supabase/baseline/...:65598) e foram aplicadas out-of-band
-- (docs/db/POLITICA_DDL.md). O valor dela e permitir o replay em banco limpo.
--
-- Portanto NAO rode este rollback em producao: ele derrubaria colunas usadas por
-- analytics.mv_product_cards, idx_products_slug_unique e pelas views de SEO
-- (20260611130808_seo_recreate_views_v3.sql), quebrando a loja.
--
-- Este arquivo existe para cumprir a exigencia de rollback do repo e documentar a
-- irreversibilidade. Unico uso legitimo: desfazer em um banco DESCARTAVEL de replay.

do $$
begin
  raise exception
    'rollback propositalmente bloqueado: as colunas de public.products existem em producao desde o baseline. Para desfazer num banco descartavel, remova este guard.';
end
$$;

-- Trecho de referencia (descomente apenas em banco descartavel):
-- alter table public.products
--   drop column if exists slug,
--   drop column if exists short_description,
--   drop column if exists sale_price,
--   drop column if exists product_type,
--   drop column if exists main_category_id,
--   drop column if exists organization_id,
--   drop column if exists primary_image_url,
--   drop column if exists is_featured,
--   drop column if exists is_new,
--   drop column if exists is_stockout,
--   drop column if exists is_deleted,
--   drop column if exists meta_title,
--   drop column if exists meta_description,
--   drop column if exists brand,
--   drop column if exists supplier_reference,
--   drop column if exists seo_score,
--   drop column if exists seo_last_audit_at,
--   drop column if exists search_vector,
--   drop column if exists schema_json,
--   drop column if exists ai_title,
--   drop column if exists ai_summary;
-- alter table public.products drop column if exists is_active;
