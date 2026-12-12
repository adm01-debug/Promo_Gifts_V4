-- =============================================================================
-- ZD-09: Views somente-leitura para o site Promo_Brindes_V1
-- Z-148 . v_site_product_techniques  -- tecnicas por produto
-- Z-153 . v_site_price_bands         -- faixas de preco "a partir de"
-- Z-158 -- ADIADA (ZD-11 pendente: lista de SKUs + prazo por produto ausente)
-- Autorizacao: ZD-09 (02/12/2026) -- agente cria direto no BD Gold com migration
--              espelho no repo do V4.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Z-148 . v_site_product_techniques
-- Colunas: sku, tecnica, nome_amigavel, area, area_nome, cores_maximas,
--          minimo_unidades, prazo_dias_uteis
-- Sem custo, margem ou fornecedor.
-- GRANT SELECT TO anon (site le sem auth).
-- ---------------------------------------------------------------------------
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
  COALESCE(pt.estimated_days, 0)                                  AS prazo_dias_uteis
FROM       public.print_area_techniques pat
JOIN       public.products p
        ON p.id = pat.product_id
JOIN       public.tabela_preco_gravacao_oficial tpg
        ON tpg.id = pat.tabela_preco_id
LEFT JOIN  public.personalization_technique_mappings ptm
        ON ptm.tecnica_gravacao_codigo = tpg.codigo_tabela
       AND ptm.is_primary = true
LEFT JOIN  public.personalization_techniques pt
        ON pt.id = ptm.personalization_tech_id
WHERE pat.is_active = true
  AND tpg.ativo     = true;

COMMENT ON VIEW public.v_site_product_techniques IS
  'Z-148 / ZD-09 (02-12-2026): tecnicas disponiveis por SKU para o site. '
  'Sem custo, margem ou fornecedor. prazo_dias_uteis = 0 quando nao mapeado.';

REVOKE INSERT, UPDATE, DELETE ON public.v_site_product_techniques
  FROM anon, authenticated, public;

GRANT SELECT ON public.v_site_product_techniques TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Z-153 . v_site_price_bands
-- Colunas: sku, a_partir_de_100, a_partir_de_300, a_partir_de_500, moeda,
--          valid_until (NULL ate que tabela de vigencia seja criada)
-- Preco = menor preco_unitario de qualquer tecnica ativa para o produto
--         na faixa de quantidade, arredondado para a dezena.
-- Sem custo, margem ou fornecedor.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Z-158 . v_site_lead_time -- ADIADA
-- Motivo: ZD-11 pendente ("sem prazo generico -- so por produto").
-- A tabela production_lead_time_calendar nao existe no schema atual.
-- Criar esta view quando o dono enviar a lista dos 40 SKUs com seus prazos.
-- ---------------------------------------------------------------------------
-- (nenhum DDL emitido para Z-158 nesta migration)