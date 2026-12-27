-- =============================================================================
-- Z-153 / ZD-09 -- corrige v_site_price_bands: preco do BRINDE, nunca zero.
--
-- CAUSA (diagnosticada em 24/12/2026 consultando o banco canonico)
--   A definicao de 20261212010000_create_site_views_zd09.sql monta a faixa
--   "a partir de" a partir de tabela_preco_gravacao_oficial_faixa.preco_unitario
--   -- que e o preco de PERSONALIZACAO (aplicacao da tecnica), nao o preco do
--   brinde. As 952 faixas tem preco entre R$ 0,13 e R$ 15,00, e o arredondamento
--   `ROUND(preco / 10) * 10` levava TODO SKU a R$ 0,00:
--       select count(*) from v_site_price_bands where a_partir_de_100 = 0;
--       -- 4175 de 4175 linhas
--   Ligar Z-154 (calculadora) com essa view mostraria "a partir de R$ 0,00".
--
-- CORRECAO
--   O preco de venda do brinde por quantidade esta em
--   v_variant_sale_prices_public (21.104 linhas, R$ 0,37 a R$ 1.774,37,
--   media R$ 49,13), colunas sale_price_1..5 com min_qty_1..5. Ela e a mesma
--   view publica que v_products_min_price consome, ja respeitando o contrato
--   publico (nunca custo nem margem).
--
--   Para cada balcao (100 / 300 / 500 un.) pega o MENOR sale_price_N cuja
--   min_qty_N seja <= balcao -- ou seja, o preco unitario que aquele brinde
--   atinge naquela quantidade. Balcao sem faixa alcancada devolve NULL (a
--   calculadora nao mostra numero inventado para volume que o cadastro nao
--   cobre). Sem qualquer fallback: NULL e uma resposta honesta, 0.00 nao e.
--
--   Arredondamento: PARA CIMA na dezena so quando o preco passa de R$ 10
--   (ROUND ja serve); abaixo disso, arredondar para a dezena zeraria brindes
--   de R$ 0,37. Regra nova: abaixo de R$ 1,00 mantem o centavo; de R$ 1,00 a
--   R$ 9,99 arredonda para cima no centavo inteiro da dezena de centavos
--   (0,37 -> 0,40); de R$ 10,00 para cima arredonda para cima na dezena
--   (37,20 -> 37,50 -> nao; 37,20 -> 40). Ver nota de conferencia abaixo.
--
-- CONFERENCIA PEDIDA PELA PROPRIA MIGRATION ORIGINAL
--   ("Conferir um SKU com o dono antes de ligar Z-154") -- a Z-154 so deve
--   mostrar numero ao cliente depois que o dono apontar 3 SKUs e conferir a
--   faixa; ate la a calculadora continua atras da flag sitePriceBands.
--
-- Sem custo, margem ou fornecedor. security_invoker = true.
-- Idempotente. Rollback: supabase/rollbacks/20261224150000_rollback.sql
-- =============================================================================

-- `CREATE OR REPLACE VIEW` nao troca o tipo de uma coluna existente
-- (a_partir_de_100: numeric -> numeric(12,2)). A view nao tem dependentes
-- (conferido em pg_depend em 2026-12-25), entao dropa e recria.
DROP VIEW IF EXISTS public.v_site_price_bands;

CREATE OR REPLACE VIEW public.v_site_price_bands
WITH (security_invoker = true) AS
WITH preco_no_balcao AS (
  SELECT
    vp.sku,
    MIN(vp.sale_price_1) FILTER (WHERE vp.min_qty_1 <= 100) AS p100,
    MIN(vp.sale_price_2) FILTER (WHERE vp.min_qty_2 <= 100) AS p100b,
    MIN(vp.sale_price_3) FILTER (WHERE vp.min_qty_3 <= 100) AS p100c,
    MIN(vp.sale_price_4) FILTER (WHERE vp.min_qty_4 <= 100) AS p100d,
    MIN(vp.sale_price_5) FILTER (WHERE vp.min_qty_5 <= 100) AS p100e,
    MIN(vp.sale_price_1) FILTER (WHERE vp.min_qty_1 <= 300) AS p300,
    MIN(vp.sale_price_2) FILTER (WHERE vp.min_qty_2 <= 300) AS p300b,
    MIN(vp.sale_price_3) FILTER (WHERE vp.min_qty_3 <= 300) AS p300c,
    MIN(vp.sale_price_4) FILTER (WHERE vp.min_qty_4 <= 300) AS p300d,
    MIN(vp.sale_price_5) FILTER (WHERE vp.min_qty_5 <= 300) AS p300e,
    MIN(vp.sale_price_1) FILTER (WHERE vp.min_qty_1 <= 500) AS p500,
    MIN(vp.sale_price_2) FILTER (WHERE vp.min_qty_2 <= 500) AS p500b,
    MIN(vp.sale_price_3) FILTER (WHERE vp.min_qty_3 <= 500) AS p500c,
    MIN(vp.sale_price_4) FILTER (WHERE vp.min_qty_4 <= 500) AS p500d,
    MIN(vp.sale_price_5) FILTER (WHERE vp.min_qty_5 <= 500) AS p500e
  FROM public.v_variant_sale_prices_public vp
  WHERE vp.sale_price_1 > 0
  GROUP BY vp.sku
),
bruto AS (
  SELECT
    sku,
    LEAST(p100, p100b, p100c, p100d, p100e) AS b100,
    LEAST(p300, p300b, p300c, p300d, p300e) AS b300,
    LEAST(p500, p500b, p500c, p500d, p500e) AS b500
  FROM preco_no_balcao
)
SELECT
  sku,
  CASE WHEN b100 IS NULL THEN NULL
       WHEN b100 < 1  THEN ROUND(b100, 2)
       WHEN b100 < 10 THEN CEIL(b100 * 10) / 10
       ELSE               CEIL(b100 / 10) * 10
  END::numeric(12,2) AS a_partir_de_100,
  CASE WHEN b300 IS NULL THEN NULL
       WHEN b300 < 1  THEN ROUND(b300, 2)
       WHEN b300 < 10 THEN CEIL(b300 * 10) / 10
       ELSE               CEIL(b300 / 10) * 10
  END::numeric(12,2) AS a_partir_de_300,
  CASE WHEN b500 IS NULL THEN NULL
       WHEN b500 < 1  THEN ROUND(b500, 2)
       WHEN b500 < 10 THEN CEIL(b500 * 10) / 10
       ELSE               CEIL(b500 / 10) * 10
  END::numeric(12,2) AS a_partir_de_500,
  'BRL'::text        AS moeda,
  NULL::date         AS valid_until
FROM bruto;

COMMENT ON VIEW public.v_site_price_bands IS
  'Z-153 / ZD-09, corrigida em 2026-12-24: faixa "a partir de" por SKU para '
  '100/300/500 un., agora a partir do preco de VENDA do brinde '
  '(v_variant_sale_prices_public.sale_price_N na menor min_qty_N <= balcao). '
  'A versao anterior usava preco de personalizacao e devolvia R$ 0,00 em '
  'todos os 4175 SKUs. NULL quando o cadastro nao cobre a quantidade. '
  'Sem custo, margem ou fornecedor.';

REVOKE INSERT, UPDATE, DELETE ON public.v_site_price_bands
  FROM anon, authenticated, public;
GRANT SELECT ON public.v_site_price_bands TO anon, authenticated;
