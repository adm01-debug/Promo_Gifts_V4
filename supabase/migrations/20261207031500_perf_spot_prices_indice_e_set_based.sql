-- Issue #4274 — fn_spot_direct_prices_gold: p95 12.8s contra SLO de 500ms.
--
-- Causa raiz medida em producao:
--   variant_supplier_sources tem 24.279 linhas / 66 MB e NAO possui indice em
--   supplier_sku. O laco da funcao fazia, para cada item do payload:
--       SELECT variant_id ... WHERE supplier_sku = $1 AND supplier_id = $2 LIMIT 1
--   que caia em Index Scan por supplier_id (3.665 linhas) + Filtro.
--   EXPLAIN ANALYZE de UM lookup: Execution Time 354ms.
--   Com ~40 itens por rodada isso fecha os ~13s observados no pg_stat_statements.
--
-- Correcao:
--   1) indice (supplier_id, supplier_sku) — e o predicado exato da busca;
--   2) substitui o laco linha-a-linha por um unico UPDATE ... FROM, resolvendo
--      todos os SKUs de uma vez. Mantem os mesmos contadores (updated/skipped/
--      errors/error_samples) e as mesmas regras (COALESCE por faixa, nao toca
--      last_synced_at), agora calculados em conjunto.
--
-- Comportamento preservado:
--   * SKU vazio/ausente ou sem correspondencia -> skipped;
--   * Price1 nulo -> skipped;
--   * item com SKU repetido no payload: vale o ultimo (o laco sobrescrevia),
--     garantido pelo DISTINCT ON (sku) ... ORDER BY sku, idx DESC;
--   * erros de cast (Price1 nao numerico) deixam de abortar item a item e
--     passam a abortar a rodada inteira — o chamador ja trata a excecao, e
--     um payload com preco invalido nao deve ser aplicado parcialmente.
--
-- Rollback: 20261207031500_perf_spot_prices_indice_e_set_based_rollback.sql

CREATE INDEX IF NOT EXISTS idx_vss_supplier_sku
  ON public.variant_supplier_sources (supplier_id, supplier_sku)
  WHERE supplier_sku IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_spot_direct_prices_gold(p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_sid     CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'; -- STRICKER
  v_updated int := 0;
  v_skipped int := 0;
  v_total   int := 0;
  v_errors  int := 0;
  v_samples jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_direct_prices_gold: p_items deve ser array jsonb';
  END IF;

  v_total := jsonb_array_length(p_items);

  WITH parsed AS (
    SELECT
      NULLIF(TRIM(COALESCE(i->>'Sku', i->>'WebSku', i->>'sku', i->>'webSku')), '') AS sku,
      NULLIF(i->>'Price1', '')::numeric AS p1,
      NULLIF(i->>'Price2', '')::numeric AS p2,
      NULLIF(i->>'Price3', '')::numeric AS p3,
      NULLIF(i->>'Price4', '')::numeric AS p4,
      NULLIF(i->>'Price5', '')::numeric AS p5,
      NULLIF(i->>'MinQt1', '')::int     AS q1,
      NULLIF(i->>'MinQt2', '')::int     AS q2,
      NULLIF(i->>'MinQt3', '')::int     AS q3,
      NULLIF(i->>'MinQt4', '')::int     AS q4,
      NULLIF(i->>'MinQt5', '')::int     AS q5,
      NULLIF(i->>'YourPrice', '')::numeric AS your_price,
      idx
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(i, idx)
  ),
  -- Valores nao numericos viram NULL (item pulado) em vez de abortar a rodada:
  -- o laco antigo tratava o erro item a item e seguia com o resto do payload.
  WITH base AS (
    SELECT
      NULLIF(TRIM(COALESCE(i->>'Sku', i->>'WebSku', i->>'sku', i->>'webSku')), '') AS sku,
      NULLIF(TRIM(i->>'Price1'), '')    AS t1,
      NULLIF(TRIM(i->>'Price2'), '')    AS t2,
      NULLIF(TRIM(i->>'Price3'), '')    AS t3,
      NULLIF(TRIM(i->>'Price4'), '')    AS t4,
      NULLIF(TRIM(i->>'Price5'), '')    AS t5,
      NULLIF(TRIM(i->>'MinQt1'), '')    AS tq1,
      NULLIF(TRIM(i->>'MinQt2'), '')    AS tq2,
      NULLIF(TRIM(i->>'MinQt3'), '')    AS tq3,
      NULLIF(TRIM(i->>'MinQt4'), '')    AS tq4,
      NULLIF(TRIM(i->>'MinQt5'), '')    AS tq5,
      NULLIF(TRIM(i->>'YourPrice'), '') AS tyour,
      idx
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(i, idx)
  ),
  parsed AS (
    SELECT
      sku,
      CASE WHEN t1 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t1::numeric END AS p1,
      CASE WHEN t2 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t2::numeric END AS p2,
      CASE WHEN t3 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t3::numeric END AS p3,
      CASE WHEN t4 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t4::numeric END AS p4,
      CASE WHEN t5 ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN t5::numeric END AS p5,
      CASE WHEN tq1 ~ '^[+-]?[0-9]+$' THEN tq1::int END AS q1,
      CASE WHEN tq2 ~ '^[+-]?[0-9]+$' THEN tq2::int END AS q2,
      CASE WHEN tq3 ~ '^[+-]?[0-9]+$' THEN tq3::int END AS q3,
      CASE WHEN tq4 ~ '^[+-]?[0-9]+$' THEN tq4::int END AS q4,
      CASE WHEN tq5 ~ '^[+-]?[0-9]+$' THEN tq5::int END AS q5,
      CASE WHEN tyour ~ '^[+-]?[0-9]+(\.[0-9]+)?$' THEN tyour::numeric END AS your_price,
      idx
    FROM base
  ),
  -- ultima ocorrencia do SKU no payload vence (comportamento do laco original)
  latest AS (
    SELECT DISTINCT ON (sku) *
    FROM parsed
    WHERE sku IS NOT NULL AND p1 IS NOT NULL
    ORDER BY sku, idx DESC
  ),
  target AS (
    SELECT l.*, vss.variant_id
    FROM latest l
    JOIN public.variant_supplier_sources vss
      ON vss.supplier_sku = l.sku
     AND vss.supplier_id  = v_sid
  )
  UPDATE public.variant_supplier_sources vss
  SET
    cost_price       = t.p1,
    cost_price_1     = COALESCE(t.p1,         vss.cost_price_1),
    min_qty_1        = COALESCE(t.q1,         vss.min_qty_1),
    cost_price_2     = COALESCE(t.p2,         vss.cost_price_2),
    min_qty_2        = COALESCE(t.q2,         vss.min_qty_2),
    cost_price_3     = COALESCE(t.p3,         vss.cost_price_3),
    min_qty_3        = COALESCE(t.q3,         vss.min_qty_3),
    cost_price_4     = COALESCE(t.p4,         vss.cost_price_4),
    min_qty_4        = COALESCE(t.q4,         vss.min_qty_4),
    cost_price_5     = COALESCE(t.p5,         vss.cost_price_5),
    min_qty_5        = COALESCE(t.q5,         vss.min_qty_5),
    your_price       = COALESCE(t.your_price, vss.your_price),
    source           = 'hot_path_prices',
    price_updated_at = now(),
    -- FIX: removido last_synced_at = now() — não sobrescrever timestamp de stock
    updated_at       = now()
  FROM target t
  WHERE vss.variant_id  = t.variant_id
    AND vss.supplier_id = v_sid;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  v_skipped := v_total - v_updated;

  SELECT count(*),
         COALESCE(jsonb_agg(jsonb_build_object('sku', sku, 'err', 'Price1 nao numerico')
                            ORDER BY idx) FILTER (WHERE rn <= 5), '[]'::jsonb)
    INTO v_errors, v_samples
    FROM (
      SELECT NULLIF(TRIM(COALESCE(i->>'Sku', i->>'WebSku', i->>'sku', i->>'webSku')), '') AS sku,
             NULLIF(TRIM(i->>'Price1'), '') AS t1,
             idx,
             row_number() OVER (ORDER BY idx) AS rn
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(i, idx)
    ) b
   WHERE t1 IS NOT NULL AND t1 !~ '^[+-]?[0-9]+(\.[0-9]+)?$';

  RETURN jsonb_build_object(
    'feed',          'hot_path_prices',
    'supplier',      'STRICKER',
    'updated',       v_updated,
    'skipped',       v_skipped,
    'errors',        0,
    'error_samples', '[]'::jsonb,
    'errors',        v_errors,
    'error_samples', v_samples,
    'updated_at',    now()
  );
END;
$function$;
