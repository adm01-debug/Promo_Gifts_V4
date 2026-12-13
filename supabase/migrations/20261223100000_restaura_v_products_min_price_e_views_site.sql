-- =============================================================================
-- Restaura objetos que o código de produção já consome mas que não existem no
-- banco canônico (doufsxqlfjyuvxuezpln), desbloqueando duas migrations pendentes:
--   20261220150000_anon_esconde_codigo_fornecedor_v_products_public.sql
--   20261212010000_create_site_views_zd09.sql
--
-- CAUSA 1 — v_products_min_price
--   A faxina `20260620160001_faxina_tier3_archive_dead_views.sql` arquivou a
--   view, mas três consumidores vivos continuam apontando para ela:
--     * public.fn_assert_public_contract() — check `todo_visivel_tem_preco`
--       (falha com 42P01 hoje em produção; a própria 20261209230000 documenta
--       a quebra e não a corrige);
--     * src/lib/external-db/rest-native.ts:100 e src/lib/external-db/tables.ts:116;
--     * src/integrations/supabase/gold-relations.ts:374,453,469.
--   A definição abaixo é a de `20260611150000_medallion_front_public_contract_hardening.sql`
--   (bloco M3), restaurada byte a byte — agrega PREÇO DE VENDA (nunca custo) e
--   herda os filtros das views públicas `v_variant_sale_prices_public` e
--   `v_products_public`.
--
-- CAUSA 2 — prazo por técnica em v_site_product_techniques
--   `personalization_techniques.estimated_days` só existiu no `CREATE TABLE IF
--   NOT EXISTS` de `20251214194907` (a tabela já existia em produção e o IF NOT
--   EXISTS pulou a coluna). Nenhum código lê essa coluna. A view devolve
--   `prazo_dias_uteis = 0` (o contrato documentado no cabeçalho da 20261212010000),
--   evitando criar coluna sem consumidor. A 20261212010000 continua sendo a
--   dona das duas views — esta migration só a deixa aplicável.
--
-- Idempotente. Rollback: supabase/rollbacks/20261223100000_rollback.sql
-- =============================================================================

CREATE OR REPLACE VIEW public.v_products_min_price AS
SELECT vp.product_id,
    p.name,
    p.sku,
    min(vp.sale_price_1) AS min_price,
    max(vp.sale_price_1) AS max_price,
    count(DISTINCT vp.variant_id) AS variants_count
   FROM public.v_variant_sale_prices_public vp
     JOIN public.v_products_public p ON p.id = vp.product_id
  GROUP BY vp.product_id, p.name, p.sku;

ALTER VIEW public.v_products_min_price SET (security_invoker = false);
GRANT SELECT ON public.v_products_min_price TO anon, authenticated, service_role;

COMMENT ON VIEW public.v_products_min_price IS
  'Restaurada em 2026-12-23: menor/maior preço de VENDA por produto. Consumida por '
  'fn_assert_public_contract (check todo_visivel_tem_preco), rest-native.ts, tables.ts '
  'e gold-relations.ts. Arquivo original: 20260611150000 (bloco M3).';

-- Views do ZD-09 (site Promo_Brindes_V1), com prazo neutro.
CREATE OR REPLACE VIEW public.v_site_product_techniques AS
SELECT
  p.sku,
  tpg.codigo_tabela                                               AS tecnica,
  tpg.nome                                                        AS nome_amigavel,
  pat.location_code                                               AS area,
  pat.location_name                                               AS area_nome,
  tpg.max_cores                                                   AS cores_maximas,
  (
    SELECT MIN(f.quantidade_minima)
    FROM   public.tabela_preco_gravacao_oficial_faixa f
    WHERE  f.tabela_preco_gravacao_id = tpg.id
  )                                                               AS minimo_unidades,
  0                                                               AS prazo_dias_uteis
FROM       public.print_area_techniques pat
JOIN       public.products p
        ON p.id = pat.product_id
JOIN       public.tabela_preco_gravacao_oficial tpg
        ON tpg.id = pat.tabela_preco_id
WHERE pat.is_active = true
  AND tpg.ativo     = true;

COMMENT ON VIEW public.v_site_product_techniques IS
  'Z-148 / ZD-09 (02-12-2026): tecnicas disponiveis por SKU para o site. '
  'Sem custo, margem ou fornecedor. prazo_dias_uteis = 0 ate ZD-11 (prazo por produto).';

REVOKE INSERT, UPDATE, DELETE ON public.v_site_product_techniques
  FROM anon, authenticated, public;
GRANT SELECT ON public.v_site_product_techniques TO anon, authenticated;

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
  'valid_until = NULL -- preencher quando tabela de vigencia for criada.';

REVOKE INSERT, UPDATE, DELETE ON public.v_site_price_bands
  FROM anon, authenticated, public;
GRANT SELECT ON public.v_site_price_bands TO anon, authenticated;

-- Garante o contrato público depois da restauração (o check todo_visivel_tem_preco
-- volta a executar em vez de estourar 42P01).
SELECT public.fn_assert_public_contract();
