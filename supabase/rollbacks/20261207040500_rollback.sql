-- Rollback de supabase/migrations/20261207040500_corrige_view_badge_produto.sql
--
-- Devolve `v_product_active_badge` lendo `suppliers` direto, como estava em
-- produção em 07/12/2026 (md5 de pg_get_viewdef: bdb77ad96859437a4dcefe6d1130c1d5).
-- Aplicar isto faz a view voltar a estourar `42501 permission denied for table
-- suppliers` para qualquer usuário logado — é o estado anterior, não um estado
-- saudável. O corpo abaixo é o que o Postgres devolve em pg_get_viewdef, com a
-- fonte do JOIN de volta em `suppliers`; o Postgres reimprime a definição de uma
-- view, então a conferência aqui é pelo texto do JOIN, não por md5.

CREATE OR REPLACE VIEW public.v_product_active_badge
WITH (security_invoker = true) AS
 SELECT p.id AS product_id,
    p.sku,
    p.name,
    p.is_active,
    p.is_stockout,
    p.is_new,
    p.is_bestseller,
    p.is_featured,
    false AS is_on_sale,
    p.has_gift_box,
    p.has_commercial_packaging,
    p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold AS is_low_stock,
    p.is_active AND p.price_last_verified_at IS NOT NULL AND (EXTRACT(epoch FROM now() - p.price_last_verified_at) / 86400::numeric) > COALESCE(p.price_freshness_threshold_days, 60)::numeric AS is_price_stale,
    round(EXTRACT(epoch FROM now() - p.price_last_verified_at) / 86400::numeric)::integer AS price_freshness_days_ago,
        CASE
            WHEN p.is_new AND p.novelty_expires_at IS NOT NULL AND p.novelty_expires_at > now() THEN GREATEST(0, EXTRACT(day FROM p.novelty_expires_at - now())::integer)
            ELSE NULL::integer
        END AS novelty_days_remaining,
        CASE
            WHEN p.is_new AND p.novelty_expires_at IS NOT NULL AND p.novelty_expires_at > now() THEN 'countdown'::text
            WHEN p.is_new THEN 'fallback'::text
            ELSE NULL::text
        END AS novelty_badge_subtype,
        CASE
            WHEN p.is_stockout THEN 'stockout'::text
            WHEN p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold THEN 'low_stock'::text
            WHEN p.is_new THEN 'new'::text
            WHEN p.is_bestseller THEN 'bestseller'::text
            WHEN p.is_featured THEN 'featured'::text
            WHEN false THEN 'on_sale'::text
            WHEN p.has_gift_box THEN 'gift_box'::text
            ELSE 'none'::text
        END AS active_badge,
        CASE
            WHEN NOT p.is_active THEN NULL::text
            WHEN p.is_stockout THEN 'stockout'::text
            WHEN p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold THEN 'low_stock'::text
            WHEN p.is_new THEN 'new'::text
            WHEN p.is_bestseller THEN 'bestseller'::text
            WHEN p.is_featured THEN 'featured'::text
            WHEN false THEN 'on_sale'::text
            WHEN p.has_gift_box THEN 'gift_box'::text
            ELSE 'none'::text
        END AS catalog_badge,
        CASE
            WHEN NOT p.is_active THEN NULL::text
            WHEN p.is_stockout THEN 'Fora de estoque'::text
            WHEN p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold THEN 'Estoque baixo'::text
            WHEN p.is_new AND p.novelty_expires_at > now() THEN 'Novidade'::text
            WHEN p.is_new THEN 'Novo'::text
            WHEN p.is_bestseller THEN 'Mais vendido'::text
            WHEN p.is_featured THEN 'Destaque'::text
            WHEN false THEN 'Promoção'::text
            WHEN p.has_gift_box THEN 'Embalagem especial'::text
            ELSE NULL::text
        END AS active_badge_label,
        CASE
            WHEN NOT p.is_active THEN NULL::text
            WHEN p.is_stockout THEN 'red'::text
            WHEN p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold THEN 'orange'::text
            WHEN p.is_new THEN 'blue'::text
            WHEN p.is_bestseller THEN 'amber'::text
            WHEN p.is_featured THEN 'purple'::text
            WHEN false THEN 'green'::text
            WHEN p.has_gift_box THEN 'teal'::text
            ELSE NULL::text
        END AS active_badge_color,
    p.is_stockout::integer + p.is_new::integer + p.is_bestseller::integer + p.is_featured::integer + 0 + p.has_gift_box::integer +
        CASE
            WHEN p.stock_quantity > 0 AND p.stock_quantity <= s.low_stock_threshold THEN 1
            ELSE 0
        END AS total_badges_ativos,
    p.novelty_expires_at,
    p.novelty_detected_at,
    p.price_last_verified_at,
    p.price_updated_at,
    p.price_freshness_threshold_days,
    p.supplier_id,
    s.low_stock_threshold,
    p.updated_at
   FROM products p
     JOIN suppliers s ON s.id = p.supplier_id;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'v_product_active_badge'
      AND pg_get_viewdef(c.oid, true) LIKE '%JOIN suppliers s%'
  ) THEN
    RAISE EXCEPTION 'rollback nao devolveu o JOIN em suppliers';
  END IF;
END
$$;
