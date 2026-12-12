-- Rollback: supabase/rollbacks/20261207040500_rollback.sql
--
-- `public.v_product_active_badge` estoura para qualquer usuário logado:
--
--   ERROR: 42501: permission denied for table suppliers
--
-- A view tem `GRANT SELECT` para `authenticated` e `security_invoker=true`, mas
-- faz `JOIN suppliers`, e `suppliers` não tem SELECT para `authenticated` (é de
-- propósito: existe `v_suppliers_public` para isso). Resultado: a view nunca
-- respondeu para ninguém fora do dono do banco.
--
-- A única coluna que ela usa de `suppliers` é `low_stock_threshold`. Essa coluna
-- já é legível por `authenticated` e por `anon` através de `v_suppliers_public`
-- (`SELECT id, name, code, ..., low_stock_threshold FROM suppliers`, sem WHERE).
-- Então a correção é trocar a fonte do JOIN, e não dar GRANT em `suppliers`:
-- ninguém passa a ver nada que já não visse.
--
-- Conferido em produção em 07/12/2026, antes de escrever esta migration:
--   products JOIN suppliers           -> 8481 linhas
--   products JOIN v_suppliers_public  -> 8481 linhas
--   linhas com low_stock_threshold diferente entre as duas fontes -> 0
-- (`v_suppliers_public` não filtra linha nenhuma e a chave do JOIN é a mesma.)
--
-- Nada mais muda: mesmas colunas, mesma ordem, mesmos tipos, `security_invoker`
-- segue `true` (o lado `products` continua respeitando a RLS de quem abre) e as
-- permissões da view são preservadas pelo CREATE OR REPLACE. A view não escreve.
-- O bloco no fim falha a migration se algum desses pontos sair do lugar ou se a
-- view continuar ilegível para `authenticated`.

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
     JOIN v_suppliers_public s ON s.id = p.supplier_id;

DO $$
DECLARE
  v_opts text;
BEGIN
  SELECT coalesce(c.reloptions::text, '') INTO v_opts
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'v_product_active_badge';

  IF v_opts NOT LIKE '%security_invoker=true%' THEN
    RAISE EXCEPTION 'v_product_active_badge perdeu security_invoker=true (reloptions=%)', v_opts;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'v_product_active_badge'
      AND pg_get_viewdef(c.oid, true) LIKE '%JOIN v_suppliers_public s%'
  ) THEN
    RAISE EXCEPTION 'v_product_active_badge nao esta lendo v_suppliers_public';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.v_product_active_badge', 'SELECT') THEN
    RAISE EXCEPTION 'v_product_active_badge perdeu SELECT para authenticated';
  END IF;

  BEGIN
    SET LOCAL ROLE authenticated;
    PERFORM count(*) FROM v_product_active_badge;
    RESET ROLE;
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    RAISE EXCEPTION 'v_product_active_badge continua ilegivel para authenticated: % (%)', SQLERRM, SQLSTATE;
  END;
END
$$;
