-- Migration: 20261205150000_xbz_stock_fast_sync_quantity_field
-- Rollback: supabase/rollbacks/20261205150000_rollback.sql
--
-- Causa (medida em producao, 2026-12-05):
--   O catalogo XBZ exibia ao cliente o estoque de junho. O dado BOM chega e e
--   gravado: `fn_import_stock_xbz` grava `stock_data->>'Quantity'` (estoque
--   total do fornecedor) e em 2026-12-05 havia 11.658 linhas com esse campo,
--   9.843 atualizadas no proprio dia. Mas o cron `xbz-stock-sync` (jobid 277,
--   `53 * * * *`) chama `fn_xbz_stock_fast_sync_v3`, que le o campo ERRADO —
--   `raw_data->>'QuantidadeDisponivel'`, um residuo estatico que nunca foi
--   alimentado pela API (a coluna `_ruiz_sync_at` e NULL em 100% das linhas) —
--   e sobrescreve `variant_supplier_sources.quantity`,
--   `stock_main_warehouse` e `product_variants.stock_quantity` com ele.
--
--   Prova num SKU real (`00002-AZU`): `stock_data.Quantity` = 843.241
--   (correto), `raw_data.QuantidadeDisponivel` = 222.075 (ruim), e
--   `vss.quantity` = `pv.stock_quantity` = 222.075, sincronizados as 08:53 do
--   dia 2026-12-05. O cron tem 0 falhas em 490 execucoes: ele "passa" porque
--   nao sabe que esta apagando o dado bom.
--
--   Escala medida: 9.184 das 11.658 linhas divergem entre as duas fontes; se
--   a fonte correta fosse usada, 9.046 linhas de `variant_supplier_sources`
--   mudariam, 577 ficariam zeradas (estoque esgotado de verdade, exibido como
--   disponivel hoje) e 903 voltariam a ter estoque (esgotado hoje, disponivel
--   de verdade).
--
-- Correcao:
--   Reaponta as duas CTEs para `stock_data ? 'Quantity'` /
--   `stock_data->>'Quantity'`, exatamente como `fn_import_stock_xbz` ja faz,
--   e alinha `stock_main_warehouse` com `quantity` (mesma convencao da funcao
--   de importacao). `stock_data->>'QuantityMainWarehouse'` NAO e usado: e o
--   estoque de um unico armazem (ex.: 136 unidades onde o total e 7.105) e
--   zeraria praticamente todo o catalogo.
--
--   O preco (`raw_data->>'PrecoVenda'`) fica como esta: 14.177 dos 14.239
--   registros tem valor > 0 vindo dessa fonte, e ela nao esta no escopo deste
--   defeito.
--
--   Filtro de nulo explicito: a chave existir nao garante valor utilizavel —
--   `stock_data ? ''Quantity''` e VERDADEIRO quando o valor e JSON null. O
--   COALESCE(..., 0) da funcao original transformaria esse null em zero e o
--   produto apareceria esgotado sem motivo. Por isso o predicado e
--   `NULLIF(stock_data->>''Quantity'', '''') IS NOT NULL`: linha sem valor
--   numerico fica intocada. Medido em 2026-12-05: nenhuma das 11.658 linhas
--   com a chave tem valor nulo, entao o filtro e preventivo.
--
--   Nenhuma linha e tocada por esta migration: ela apenas substitui o corpo da
--   funcao. A aplicacao real acontece na proxima execucao do cron (minuto 53).

CREATE OR REPLACE FUNCTION public.fn_xbz_stock_fast_sync_v3(p_supplier_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET statement_timeout = '120s'
AS $fn$
DECLARE
  v_vss_updated      int := 0;
  v_variants_updated int := 0;
  v_t0               timestamptz := clock_timestamp();
BEGIN
  -- 1) variant_supplier_sources: Quantity e o estoque total do fornecedor.
  WITH raw_vals AS (
    SELECT
      supplier_sku,
      GREATEST((stock_data->>'Quantity')::numeric, 0) AS qty,
      NULLIF((raw_data->>'PrecoVenda')::numeric, 0)                          AS preco
    FROM supplier_products_raw
    WHERE supplier_id = p_supplier_id
      AND NULLIF(stock_data->>'Quantity', '') IS NOT NULL
  )
  UPDATE variant_supplier_sources vss
  SET
    quantity             = rv.qty,
    stock_main_warehouse = rv.qty,
    cost_price           = COALESCE(rv.preco, vss.cost_price),
    last_synced_at       = now()
  FROM raw_vals rv
  WHERE vss.supplier_sku = rv.supplier_sku
    AND vss.supplier_id  = p_supplier_id
    AND (
      vss.quantity IS DISTINCT FROM rv.qty
      OR (rv.preco IS NOT NULL AND vss.cost_price IS DISTINCT FROM rv.preco)
    );
  GET DIAGNOSTICS v_vss_updated = ROW_COUNT;

  -- 2) product_variants via variant_id.
  WITH raw_vals AS (
    SELECT
      variant_id,
      GREATEST((stock_data->>'Quantity')::numeric, 0) AS qty
    FROM supplier_products_raw
    WHERE supplier_id = p_supplier_id
      AND variant_id IS NOT NULL
      AND NULLIF(stock_data->>'Quantity', '') IS NOT NULL
  )
  UPDATE product_variants pv
  SET
    stock_quantity        = rv.qty,
    last_sync_at          = now(),
    last_sync_supplier_id = p_supplier_id
  FROM raw_vals rv
  WHERE pv.id = rv.variant_id
    AND pv.stock_quantity IS DISTINCT FROM rv.qty;
  GET DIAGNOSTICS v_variants_updated = ROW_COUNT;

  RETURN jsonb_build_object(
    'success',          true,
    'vss_updated',      v_vss_updated,
    'variants_updated', v_variants_updated,
    'segundos',         round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2),
    'ts',               now()
  );
END;
$fn$;

COMMENT ON FUNCTION public.fn_xbz_stock_fast_sync_v3(uuid) IS
'Propaga o estoque XBZ de supplier_products_raw para variant_supplier_sources e product_variants lendo o campo Quantity de stock_data (estoque total do fornecedor). Antes de 2026-12-05 lia QuantidadeDisponivel de raw_data, um residuo estatico que nunca foi alimentado pela API, e sobrescrevia o estoque correto com valor errado em 9.046 linhas de variant_supplier_sources.';
