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
-- DEPOIS: um unico comando. O JSON vira CTE materializada que resolve o SKU para
-- a variante, valida os campos numericos item a item e consolida cada campo com
-- "ultimo valor nao-nulo, em ordem de ocorrencia" — que e exatamente o efeito do
-- COALESCE(novo, atual) aplicado item a item pelo loop quando o payload repete
-- o mesmo SKU. Depois, um unico UPDATE ... FROM (CTE de dados, sem tabela temp:
-- seguro para chamar 2x na mesma transacao e sem exigir privilegio TEMP).
--
-- Medido no mesmo payload (5000 itens, 20.300 linhas na tabela):
--   loop      10987 ms
--   set-based  3046 ms   (3,6x mais rapido)
--
-- Semantica preservada em relacao ao loop anterior (20260607120216):
--   * o UPDATE casa por variant_id + supplier_id (variante resolvida pelo SKU),
--     como o loop; o indice em supplier_sku serve so ao lookup do SKU;
--   * erro por item: valor invalido (cast numeric/int) conta em errors, entra em
--     error_samples (ate 15: sku/err/state) e NAO aborta o lote nem atualiza a
--     linha — validado com pg_input_error_info (PG16+), sem BEGIN/EXCEPTION;
--   * updated = itens que atualizaram uma linha; skipped = itens sem SKU, SKU
--     inexistente para o fornecedor ou sem Price1; errors = itens com dado invalido;
--   * mesmos campos, mesmos COALESCE, source 'hot_path_prices',
--     como o loop (inclui last_synced_at = now()), mesmo contrato de saida.
--
-- Indice: idx_vss_supplier_sku havia sido dropado como nao usado em
-- 20260524212418_colapso_fase3_drop_unused_indexes.sql. Agora ele e usado pelo
-- hot path (lookup por supplier_sku), por isso e recriado aqui.
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_vss_supplier_sku
  ON public.variant_supplier_sources (supplier_sku);

CREATE OR REPLACE FUNCTION public.fn_spot_direct_prices_gold(
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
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

  v_total := COALESCE(jsonb_array_length(p_items), 0);

  WITH itens AS MATERIALIZED (
    SELECT t.ord,
           NULLIF(TRIM(COALESCE(
             t.e->>'Sku', t.e->>'WebSku',
             t.e->>'sku', t.e->>'webSku')), '') AS sku,
           t.e AS raw
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, ord)
  ),
  -- Apenas itens com SKU; variant_id NULL = SKU inexistente para o fornecedor (skipped).
  com_variante AS MATERIALIZED (
    SELECT i.ord, i.sku, i.raw,
           (SELECT vss.variant_id
              FROM public.variant_supplier_sources vss
             WHERE vss.supplier_sku = i.sku
               AND vss.supplier_id  = v_sid
             LIMIT 1) AS variant_id
      FROM itens i
     WHERE i.sku IS NOT NULL
  ),
  -- Primeiro campo invalido do item, na ordem do loop original (p1..p5, q1..q5, your_price).
  checados AS MATERIALIZED (
    SELECT c.ord, c.sku, c.raw, c.variant_id,
           (pg_input_error_info(bad.v, bad.t)).message        AS err_msg,
           (pg_input_error_info(bad.v, bad.t)).sql_error_code AS err_state
      FROM com_variante c
      LEFT JOIN LATERAL (
        SELECT f.v, f.t
          FROM (VALUES
                  (1,  c.raw->>'Price1',    'numeric'),
                  (2,  c.raw->>'Price2',    'numeric'),
                  (3,  c.raw->>'Price3',    'numeric'),
                  (4,  c.raw->>'Price4',    'numeric'),
                  (5,  c.raw->>'Price5',    'numeric'),
                  (6,  c.raw->>'MinQt1',    'int4'),
                  (7,  c.raw->>'MinQt2',    'int4'),
                  (8,  c.raw->>'MinQt3',    'int4'),
                  (9,  c.raw->>'MinQt4',    'int4'),
                  (10, c.raw->>'MinQt5',    'int4'),
                  (11, c.raw->>'YourPrice', 'numeric')
               ) AS f(n, v, t)
         WHERE NULLIF(f.v, '') IS NOT NULL
           AND NOT pg_input_is_valid(f.v, f.t)
         ORDER BY f.n
         LIMIT 1
      ) bad ON true
     WHERE c.variant_id IS NOT NULL
  ),
  -- Itens que atualizam: variante existente, sem erro, com Price1.
  ordenado AS MATERIALIZED (
    SELECT ord, variant_id, raw
      FROM checados
     WHERE err_msg IS NULL
       AND NULLIF(raw->>'Price1', '') IS NOT NULL
  ),
  -- Para cada variante (SKU repetido no payload inclusive): ultimo valor nao-nulo
  -- de cada campo, em ordem de ocorrencia; array vazio vira NULL e o COALESCE do
  -- SET preserva o valor atual, como COALESCE(novo, atual) no loop.
  por_variante AS (
    SELECT variant_id,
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
     GROUP BY variant_id
  ),
  s AS (
    SELECT variant_id,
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
      FROM por_variante
  ),
  atualiza AS (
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
           last_synced_at   = now(),
           updated_at       = now()
      FROM s
     WHERE vss.variant_id  = s.variant_id
       AND vss.supplier_id = v_sid
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM ordenado),
         (SELECT count(*) FROM checados WHERE err_msg IS NOT NULL),
         COALESCE((SELECT jsonb_agg(jsonb_build_object(
                             'sku', e.sku, 'err', e.err_msg, 'state', e.err_state)
                           ORDER BY e.ord)
                     FROM (SELECT sku, err_msg, err_state, ord
                             FROM checados
                            WHERE err_msg IS NOT NULL
                            ORDER BY ord
                            LIMIT 15) e), '[]'::jsonb)
    INTO v_updated, v_errors, v_errs;

  v_skipped := v_total - v_updated - v_errors;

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
