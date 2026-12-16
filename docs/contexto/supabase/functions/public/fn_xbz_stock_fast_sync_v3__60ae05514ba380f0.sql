CREATE OR REPLACE FUNCTION public.fn_xbz_stock_fast_sync_v3(p_supplier_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
 SET statement_timeout TO '300s'
AS $function$
DECLARE
  v_silver_updated   int := 0;
  v_vss_updated      int := 0;
  v_variants_updated int := 0;
  v_bronze_closed    int := 0;
  v_swatches         int := 0;
  v_changed_products uuid[] := '{}';
  v_prev_bulk        text := current_setting('app.bulk_import_mode', true);
  v_prev_src         text := current_setting('app.write_source', true);
  v_t0               timestamptz := clock_timestamp();
BEGIN
  -- Uma execução por vez (o cron já tem a trava dele; esta cobre chamada manual em paralelo).
  IF NOT pg_try_advisory_xact_lock(hashtextextended('fn_xbz_stock_fast_sync_v3', 0)) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado', 'ts', now());
  END IF;

  -- Escrita do pipeline: não cria trava falsa em products.locked_fields (fn_products_capture_manual_edits)
  -- e liga o modo em lote (os gatilhos por linha de swatches pulam; o rebuild é feito no passo 4).
  PERFORM set_config('app.write_source', 'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- PASSO 0: o numero vivo do fornecedor e raw_data.QuantidadeDisponivel (catalogo diario). Traz para
  -- stock_data.Quantity, que os passos seguintes leem. So numero JSON e so linha vista nos ultimos 7 dias.
  -- Ate 4.000 linhas por rodada (cron de hora em hora), para a primeira carga nao estourar o tempo limite.
  UPDATE public.supplier_products_raw spr
     SET stock_data      = COALESCE(spr.stock_data, '{}'::jsonb) || jsonb_build_object('Quantity', n.qty),
         stock_synced_at = now()
    FROM (
      SELECT x.id, x.qty
        FROM (
          SELECT r.id, r.stock_data->'Quantity' AS gravado,
                 LEAST(GREATEST(round((r.raw_data->>'QuantidadeDisponivel')::numeric), 0), 2000000000)::bigint AS qty
            FROM public.supplier_products_raw r
           WHERE r.supplier_id = p_supplier_id
             AND jsonb_typeof(r.raw_data->'QuantidadeDisponivel') = 'number'
             AND r.updated_at > now() - interval '7 days'
        ) x
       WHERE x.gravado IS DISTINCT FROM to_jsonb(x.qty)
       ORDER BY x.id
       LIMIT 4000
    ) n
   WHERE spr.id = n.id;

  -- PASSO 1: Bronze (stock_data.Quantity) -> Prata (produtos_padronizacao_variantes).
  -- Quantity ausente, JSON null, vazio ou não numérico: a linha fica de fora (nunca zera estoque).
  WITH src AS (
    SELECT spr.supplier_reference::text AS ref,
           LEAST(GREATEST(round(q.qty), 0), 2000000000)::int AS qty,
           CASE WHEN p.preco > 0 AND p.preco <= 999999.9999 THEN p.preco END AS preco
      FROM public.supplier_products_raw spr
      CROSS JOIN LATERAL (
        SELECT CASE
                 WHEN jsonb_typeof(spr.stock_data->'Quantity') = 'number' THEN (spr.stock_data->>'Quantity')::numeric
                 WHEN spr.stock_data->>'Quantity' ~ '^\s*[0-9]+\s*$'      THEN btrim(spr.stock_data->>'Quantity')::numeric
               END AS qty
      ) q
      CROSS JOIN LATERAL (
        SELECT CASE
                 WHEN jsonb_typeof(spr.raw_data->'PrecoVenda') = 'number' THEN (spr.raw_data->>'PrecoVenda')::numeric
                 WHEN spr.raw_data->>'PrecoVenda' ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' THEN btrim(spr.raw_data->>'PrecoVenda')::numeric
               END AS preco
      ) p
     WHERE spr.supplier_id = p_supplier_id
       AND q.qty IS NOT NULL
  )
  UPDATE public.produtos_padronizacao_variantes ppv
     SET stock_quantity  = src.qty,
         cost_price      = COALESCE(src.preco, ppv.cost_price),
         stock_synced_at = now()
    FROM src
   WHERE ppv.supplier_id       = p_supplier_id
     AND ppv.variant_reference = src.ref
     AND (ppv.stock_quantity IS DISTINCT FROM src.qty
          OR ppv.stock_synced_at IS NULL
          OR (src.preco IS NOT NULL AND ppv.cost_price IS DISTINCT FROM src.preco));
  GET DIAGNOSTICS v_silver_updated = ROW_COUNT;

  -- PASSO 2: Prata -> Ouro variant_supplier_sources (só variante ativa; custo nunca apagado por feed sem preço).
  WITH silver AS (
    SELECT DISTINCT ON (ppv.variant_id)
           ppv.variant_id,
           GREATEST(ppv.stock_quantity, 0) AS qty,
           CASE WHEN ppv.cost_price > 0 AND ppv.cost_price <= 999999.9999 THEN round(ppv.cost_price, 4) END AS cost
      FROM public.produtos_padronizacao_variantes ppv
     WHERE ppv.supplier_id = p_supplier_id
       AND ppv.variant_id IS NOT NULL
       AND ppv.stock_quantity IS NOT NULL
     ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id
  )
  UPDATE public.variant_supplier_sources vss
     SET quantity             = s.qty,
         stock_main_warehouse = s.qty,
         cost_price           = COALESCE(NULLIF(s.cost, 0), vss.cost_price),
         stock_synced_at      = now(),
         last_synced_at       = now()
    FROM silver s
    JOIN public.product_variants pv ON pv.id = s.variant_id AND pv.is_active = true
   WHERE vss.variant_id  = s.variant_id
     AND vss.supplier_id = p_supplier_id
     AND (vss.quantity IS DISTINCT FROM s.qty
          OR vss.stock_main_warehouse IS DISTINCT FROM s.qty
          OR vss.stock_synced_at IS NULL
          OR COALESCE(NULLIF(s.cost, 0), vss.cost_price) IS DISTINCT FROM vss.cost_price);
  GET DIAGNOSTICS v_vss_updated = ROW_COUNT;

  -- PASSO 3: Prata -> Ouro product_variants (só variante ativa) e guarda os produtos que mudaram.
  WITH silver AS (
    SELECT DISTINCT ON (ppv.variant_id)
           ppv.variant_id,
           GREATEST(ppv.stock_quantity, 0) AS qty
      FROM public.produtos_padronizacao_variantes ppv
     WHERE ppv.supplier_id = p_supplier_id
       AND ppv.variant_id IS NOT NULL
       AND ppv.stock_quantity IS NOT NULL
     ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id
  ),
  upd AS (
    UPDATE public.product_variants pv
       SET stock_quantity        = s.qty,
           last_sync_at          = now(),
           last_sync_supplier_id = p_supplier_id
      FROM silver s
     WHERE pv.id = s.variant_id
       AND pv.is_active = true
       AND pv.stock_quantity IS DISTINCT FROM s.qty
    RETURNING pv.product_id
  )
  SELECT count(*), COALESCE(array_agg(DISTINCT product_id), '{}'::uuid[])
    INTO v_variants_updated, v_changed_products
    FROM upd;

  -- PASSO 4a: fecha o estoque pendente no Bronze das linhas que já têm Prata e Quantity válida e carimba
  -- stock_synced_at/stock_processed_at (como fn_import_stock_xbz). Só linhas pendentes são carimbadas.
  UPDATE public.supplier_products_raw spr
     SET stock_status       = 'processed'::public.supplier_raw_status,
         stock_synced_at    = now(),
         stock_processed_at = now()
   WHERE spr.supplier_id  = p_supplier_id
     AND spr.stock_status IN ('pending'::public.supplier_raw_status, 'processing'::public.supplier_raw_status, 'failed'::public.supplier_raw_status)
     AND (jsonb_typeof(spr.stock_data->'Quantity') = 'number' OR spr.stock_data->>'Quantity' ~ '^\s*[0-9]+\s*$')
     AND EXISTS (SELECT 1
                   FROM public.produtos_padronizacao_variantes ppv
                  WHERE ppv.supplier_id       = spr.supplier_id
                    AND ppv.variant_reference = spr.supplier_reference);
  GET DIAGNOSTICS v_bronze_closed = ROW_COUNT;

  -- PASSO 4b: bulk_import_mode desliga o gatilho por linha de swatches; refaz só os produtos alterados.
  -- fn_rebuild_color_swatches retorna jsonb (PERFORM seria no-op silencioso).
  IF cardinality(v_changed_products) > 0 THEN
    UPDATE public.products p
       SET color_swatches = s.sw
      FROM (SELECT x.id, public.fn_rebuild_color_swatches(x.id) AS sw
              FROM unnest(v_changed_products) AS x(id)) s
     WHERE p.id = s.id
       AND p.color_swatches IS DISTINCT FROM s.sw;
    GET DIAGNOSTICS v_swatches = ROW_COUNT;
  END IF;

  -- devolve o contexto da transação como estava
  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);

  RETURN jsonb_build_object(
    'success',          true,
    'silver_updated',   v_silver_updated,
    'vss_updated',      v_vss_updated,
    'variants_updated', v_variants_updated,
    'bronze_closed',    v_bronze_closed,
    'swatches_rebuilt', v_swatches,
    'segundos',         round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2),
    'ts',               now()
  );
END;
$function$
