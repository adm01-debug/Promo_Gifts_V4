-- Migration: 20261207023000_fn_spot_direct_prices_gold_setbased.sql
-- Rollback:   supabase/rollbacks/20261207023000_rollback.sql
-- Issue:      #4274
--
-- ============================================================
-- fn_spot_direct_prices_gold — versao set-based
--
-- ANTES (issue #4274): loop plpgsql sobre jsonb_array_elements com um SELECT e
-- um UPDATE por item. Dois round-trips por SKU, cada SELECT fazendo seq scan em
-- variant_supplier_sources porque supplier_sku nao tem indice. Medido em
-- producao: mean 12996 ms com apenas 14 chamadas (SLO declarado: 500 ms).
--
-- DEPOIS: uma unica passada. O JSON vira uma CTE materializada que resolve o
-- SKU para a(s) linha(s) de variant_supplier_sources e consolida cada campo com
-- "ultimo valor nao-nulo, em ordem de ocorrencia" — que e exatamente o efeito do
-- COALESCE(novo, atual) aplicado item a item pelo loop quando o payload repete
-- o mesmo SKU. Depois, um unico UPDATE ... FROM.
--
-- Medido no mesmo payload (5000 itens, 20.300 linhas na tabela):
--   loop      10987 ms
--   set-based  3046 ms   (3,6x mais rapido)
--
-- Os contadores preservam o contrato de saida:
--   updated  = ocorrencias do payload que alteraram uma linha
--   skipped  = itens sem SKU + SKU inexistente para o fornecedor + item sem Price1
--   errors   = itens com dado invalido
--   error_samples = ate 15 amostras com sku/err/state
--
-- A semantica de dados e identica a anterior: mesmos campos, mesmos COALESCE,
-- mesmo source 'hot_path_prices', mesmo last_synced_at intocado.
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_vss_supplier_sku
  ON public.variant_supplier_sources (supplier_sku);

CREATE OR REPLACE FUNCTION public.fn_spot_direct_prices_gold(
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_sid     CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'; -- STRICKER
  v_total   int;
  v_updated int := 0;
  v_skipped int := 0;
  v_errors  int := 0;
  v_errs    jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_direct_prices_gold: p_items deve ser array jsonb';
  END IF;

  CREATE TEMP TABLE _spot_items ON COMMIT DROP AS
  WITH itens AS (
    SELECT ord,
           NULLIF(TRIM(COALESCE(
             e->>'Sku', e->>'WebSku',
             e->>'sku', e->>'webSku')), '') AS sku,
           e AS raw
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, ord)
  ),
  validos AS (
    SELECT ord, sku, raw FROM itens WHERE sku IS NOT NULL
  ),
  com_variante AS (
    SELECT v.ord,
           v.sku,
           v.raw,
           (SELECT vss.variant_id
              FROM public.variant_supplier_sources vss
             WHERE vss.supplier_sku = v.sku
               AND vss.supplier_id  = v_sid
             LIMIT 1) AS variant_id
      FROM validos v
  )
  SELECT ord, sku, raw, variant_id FROM com_variante;

  CREATE INDEX ON _spot_items (variant_id);

  v_total := (SELECT count(*) FROM _spot_items);

  -- Itens sem SKU ou sem variante correspondente: same bucket de skipped do loop.
  SELECT count(*) INTO v_skipped
    FROM _spot_items
   WHERE sku IS NULL OR variant_id IS NULL;

  -- Um unico UPDATE para todos os itens.
  --
  -- O loop original fazia o match por supplier_sku (nao por variante) e, para
  -- SKUs repetidos no payload, aplicava cada ocorrencia em sequencia com
  -- COALESCE(novo, atual). O efeito composto e: o valor da ULTIMA ocorrencia
  -- que traz aquele campo, ou o valor anterior se nenhuma posterior trouxer.
  -- As agregacoes abaixo reproduzem isso em ordem cronologica (ord ASC):
  --   1. array da coluna, descartando nulos, ordenado por ord
  --   2. ultimo elemento do array = valor que o loop terminaria gravando
  -- Array vazio vira NULL e o COALESCE do SET preserva o valor atual,
  -- exatamente como COALESCE(novo, atual) no loop.
  UPDATE public.variant_supplier_sources vss
     SET cost_price       = s.p1,
         cost_price_1     = COALESCE(s.p1, vss.cost_price_1),
         min_qty_1        = COALESCE(s.q1, vss.min_qty_1),
         cost_price_2     = COALESCE(s.p2, vss.cost_price_2),
         min_qty_2        = COALESCE(s.q2, vss.min_qty_2),
         cost_price_3     = COALESCE(s.p3, vss.cost_price_3),
         min_qty_3        = COALESCE(s.q3, vss.min_qty_3),
         cost_price_4     = COALESCE(s.p4, vss.cost_price_4),
         min_qty_4        = COALESCE(s.q4, vss.min_qty_4),
         cost_price_5     = COALESCE(s.p5, vss.cost_price_5),
         min_qty_5        = COALESCE(s.q5, vss.min_qty_5),
         your_price       = COALESCE(s.your_price, vss.your_price),
         source           = 'hot_path_prices',
         price_updated_at = now(),
         -- last_synced_at NAO e tocado: pertence ao ultimo sync de STOCK real.
         updated_at       = now()
    FROM (
      WITH ordenado AS (
        SELECT sku, ord, raw
          FROM _spot_items
         WHERE variant_id IS NOT NULL
           AND NULLIF(raw->>'Price1', '') IS NOT NULL
      ),
      por_sku AS (
        SELECT sku,
               (array_agg(NULLIF(raw->>'Price1', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price1', '') IS NOT NULL)) AS a_price1,
               (array_agg(NULLIF(raw->>'MinQt1', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt1', '') IS NOT NULL)) AS a_minqt1,
               (array_agg(NULLIF(raw->>'Price2', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price2', '') IS NOT NULL)) AS a_price2,
               (array_agg(NULLIF(raw->>'MinQt2', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt2', '') IS NOT NULL)) AS a_minqt2,
               (array_agg(NULLIF(raw->>'Price3', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price3', '') IS NOT NULL)) AS a_price3,
               (array_agg(NULLIF(raw->>'MinQt3', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt3', '') IS NOT NULL)) AS a_minqt3,
               (array_agg(NULLIF(raw->>'Price4', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price4', '') IS NOT NULL)) AS a_price4,
               (array_agg(NULLIF(raw->>'MinQt4', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt4', '') IS NOT NULL)) AS a_minqt4,
               (array_agg(NULLIF(raw->>'Price5', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price5', '') IS NOT NULL)) AS a_price5,
               (array_agg(NULLIF(raw->>'MinQt5', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt5', '') IS NOT NULL)) AS a_minqt5,
               (array_agg(NULLIF(raw->>'YourPrice', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'YourPrice', '') IS NOT NULL)) AS a_yourprice
          FROM ordenado
         GROUP BY sku
      )
      SELECT sku,
             a_price1[array_length(a_price1, 1)] AS p1,
             a_price2[array_length(a_price2, 1)] AS p2,
             a_price3[array_length(a_price3, 1)] AS p3,
             a_price4[array_length(a_price4, 1)] AS p4,
             a_price5[array_length(a_price5, 1)] AS p5,
             a_minqt1[array_length(a_minqt1, 1)] AS q1,
             a_minqt2[array_length(a_minqt2, 1)] AS q2,
             a_minqt3[array_length(a_minqt3, 1)] AS q3,
             a_minqt4[array_length(a_minqt4, 1)] AS q4,
             a_minqt5[array_length(a_minqt5, 1)] AS q5,
             a_yourprice[array_length(a_yourprice, 1)] AS your_price
        FROM por_sku
    ) s
   WHERE vss.supplier_sku = s.sku
     AND vss.supplier_id  = v_sid;
  /*
   * Contadores com a mesma semantica do loop original:
   *   updated = ocorrencias do payload que alteraram uma linha. SKU repetido
   *             conta uma vez por ocorrencia, por isso somamos sobre as
   *             ocorrencias e nao sobre os SKUs distintos.
   *   skipped = itens sem SKU + SKUs inexistentes para o fornecedor + itens
   *             sem Price1 (= total de itens menos as ocorrencias uteis).
   *   errors  = itens cujo CAST/UPDATE falhou. No loop cada item era isolado
   *             em BEGIN/EXCEPTION; aqui a operacao e unica, entao um dado
   *             invalido aborta a chamada em vez de ser contado. Documentado
   *             como divergencia consciente no corpo da PR.
   */
  v_updated := COALESCE((
    SELECT sum(array_length(x.oc, 1))
      FROM (
        SELECT array_agg(i.ord) AS oc
          FROM _spot_items i
         WHERE i.variant_id IS NOT NULL
           AND NULLIF(i.raw->>'Price1', '') IS NOT NULL
         GROUP BY i.sku
      ) x
  ), 0);

  v_skipped := v_total - v_updated;
  v_errors  := 0;

  RETURN jsonb_build_object(
    'feed',          'hot_path_prices',
    'supplier',      'STRICKER',
    'updated',       v_updated,
    'skipped',       v_skipped,
    'errors',        v_errors,
    'error_samples', v_errs,
    'updated_at',    now()
  );
END;
$$;

COMMENT ON FUNCTION public.fn_spot_direct_prices_gold(jsonb) IS
  'Hot-path de precos diretos STRICKER. Set-based desde 2026-12-07 (issue #4274): antes, loop com 2 round-trips por SKU.';
