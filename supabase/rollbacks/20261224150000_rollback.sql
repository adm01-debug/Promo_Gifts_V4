-- Rollback de 20261224150000_corrige_v_site_price_bands_preco_do_brinde.sql
-- Restaura a definicao de 20261212010000_create_site_views_zd09.sql (a que
-- devolve R$ 0,00 em todos os SKUs -- use so para reverter a migration).
BEGIN;
DROP VIEW IF EXISTS public.v_site_price_bands;

CREATE OR REPLACE VIEW public.v_site_price_bands AS
WITH technique_prices AS (
  SELECT
    p.sku,
    MIN(CASE
      WHEN f.quantidade_minima <= 100
        AND COALESCE(f.quantidade_maxima, 2147483647) >= 100
      THEN f.preco_unitario
    END) AS preco_min_100,
    MIN(CASE
      WHEN f.quantidade_minima <= 300
        AND COALESCE(f.quantidade_maxima, 2147483647) >= 300
      THEN f.preco_unitario
    END) AS preco_min_300,
    MIN(CASE
      WHEN f.quantidade_minima <= 500
        AND COALESCE(f.quantidade_maxima, 2147483647) >= 500
      THEN f.preco_unitario
    END) AS preco_min_500
  FROM       public.print_area_techniques pat
  JOIN       public.products p
          ON p.id = pat.product_id
  JOIN       public.tabela_preco_gravacao_oficial tpg
          ON tpg.id = pat.tabela_preco_id
  JOIN       public.tabela_preco_gravacao_oficial_faixa f
          ON f.tabela_preco_gravacao_id = tpg.id
  WHERE pat.is_active = true
    AND tpg.ativo     = true
  GROUP BY p.sku
)
SELECT
  sku,
  CASE WHEN preco_min_100 IS NOT NULL
    THEN (ROUND(preco_min_100 / 10) * 10)::numeric(12,2)
  END                AS a_partir_de_100,
  CASE WHEN preco_min_300 IS NOT NULL
    THEN (ROUND(preco_min_300 / 10) * 10)::numeric(12,2)
  END                AS a_partir_de_300,
  CASE WHEN preco_min_500 IS NOT NULL
    THEN (ROUND(preco_min_500 / 10) * 10)::numeric(12,2)
  END                AS a_partir_de_500,
  'BRL'::text        AS moeda,
  NULL::date         AS valid_until
FROM technique_prices;

COMMENT ON VIEW public.v_site_price_bands IS
  'Z-153 / ZD-09 (02-12-2026): faixa "a partir de" por SKU para 100/300/500 un. '
  'Arredonda para a dezena. Baseada em preco_unitario da menor tecnica ativa. '
  'valid_until = NULL -- preencher quando tabela de vigencia for criada. '
  'Conferir um SKU com o dono antes de ligar Z-154 (calculadora).';

REVOKE INSERT, UPDATE, DELETE ON public.v_site_price_bands
  FROM anon, authenticated, public;

GRANT SELECT ON public.v_site_price_bands TO anon, authenticated;
COMMIT;
