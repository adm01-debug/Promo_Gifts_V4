-- Rollback de 20261220185000: devolve os corpos ANTIGOS medidos em produção em 13/12/2026 (estado anterior exato).
-- Atenção: isso reintroduz os defeitos descritos na migration (estoque XBZ/SPOT fora da Prata, promoção ignorando a
-- Prata, preço SPOT com erro, fila Asia sem quarentena). Só usar se a restauração causar problema pior.
DO $g$ BEGIN PERFORM pg_advisory_xact_lock(9260101); END $g$;

-- fn_xbz_stock_fast_sync_v3
CREATE OR REPLACE FUNCTION public.fn_xbz_stock_fast_sync_v3(p_supplier_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '120s'
AS $function$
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
$function$;

-- fn_promote_padronizacao
CREATE OR REPLACE FUNCTION public.fn_promote_padronizacao(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_pid    uuid;
  v_org    uuid;
  v_locked text[];
  v_is_new boolean := false;
  v_cat_id   uuid    := NULL;
  v_cat_src  text;
  v_cat_l1   text;
  v_existing_cat uuid := NULL;
  v_min_qty  integer := NULL;
  v_display_name text;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'padronizacao_nao_encontrada', 'id', p_id);
  END IF;
  IF s.status <> 'standardized' THEN
    RETURN jsonb_build_object('success', false, 'error', 'status_invalido', 'status', s.status);
  END IF;

  PERFORM set_config('app.write_source',     'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true',     true);

  v_display_name := public.fn_display_product_name(s.name);

  SELECT id, locked_fields, category_id INTO v_pid, v_locked, v_existing_cat
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  IF v_pid IS NULL THEN
    v_is_new := true;
    SELECT organization_id INTO v_org FROM public.suppliers WHERE id = s.supplier_id;
    INSERT INTO public.products (organization_id, supplier_id, supplier_reference, sku, name, is_active, product_type, category_id, padronizacao_id)
    VALUES (v_org, s.supplier_id, s.supplier_reference,
            COALESCE(s.supplier_reference, s.name),
            COALESCE(v_display_name, s.name, 'Produto ' || s.supplier_reference),
            true, 'product', 'c0000000-0000-0000-0000-000000000000', p_id)
    RETURNING id, locked_fields INTO v_pid, v_locked;
  END IF;

  v_locked := COALESCE(v_locked, '{}');

  -- Categoria nível 1
  IF s.raw_id IS NOT NULL AND NOT ('category_id' = ANY(v_locked)) THEN
    BEGIN
      SELECT sfm.source_field INTO v_cat_src
      FROM public.supplier_field_mappings sfm
      WHERE sfm.supplier_id = s.supplier_id AND sfm.target_field = 'categories'
      LIMIT 1;
      IF v_cat_src IS NOT NULL THEN
        SELECT split_part(COALESCE(spr.raw_data ->> v_cat_src, ''), '|', 1)
        INTO v_cat_l1
        FROM public.supplier_products_raw spr WHERE spr.id = s.raw_id;
        IF NULLIF(TRIM(v_cat_l1), '') IS NOT NULL THEN
          SELECT scm.category_id INTO v_cat_id
          FROM public.supplier_categories sc
          JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
          WHERE sc.supplier_id = s.supplier_id AND TRIM(sc.supplier_code) = TRIM(v_cat_l1)
          LIMIT 1;
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;

  IF v_cat_id IS NULL AND v_existing_cat IS NULL AND NOT ('category_id' = ANY(v_locked)) THEN
    v_cat_id := public.fn_promote_category_fallback(s.name);
  END IF;

  IF s.min_quantity IS NOT NULL THEN
    SELECT GREATEST(s.min_quantity, COALESCE(c.min_order_quantity, 1))
    INTO v_min_qty
    FROM public.categories c
    WHERE c.id = COALESCE(v_cat_id,
        (SELECT category_id FROM public.products WHERE id = v_pid));
    v_min_qty := COALESCE(v_min_qty, s.min_quantity);
  END IF;

  UPDATE public.products p SET
    sku                = COALESCE(p.sku, s.supplier_reference, s.name),
    name               = CASE WHEN 'name'               = ANY(v_locked) THEN p.name               ELSE COALESCE(v_display_name, s.name, p.name)           END,
    description        = CASE WHEN 'description'        = ANY(v_locked) THEN p.description        ELSE COALESCE(s.description,        p.description)        END,
    short_description  = CASE WHEN 'short_description'  = ANY(v_locked) THEN p.short_description  ELSE COALESCE(s.short_description,  p.short_description)  END,
    cost_price         = CASE WHEN 'cost_price'         = ANY(v_locked) THEN p.cost_price         ELSE COALESCE(NULLIF(s.cost_price,      0), p.cost_price)      END,
    suggested_price    = CASE WHEN 'suggested_price'    = ANY(v_locked) THEN p.suggested_price    ELSE COALESCE(NULLIF(s.suggested_price, 0), p.suggested_price) END,
    stock_quantity     = CASE WHEN 'stock_quantity'     = ANY(v_locked) THEN p.stock_quantity     ELSE COALESCE(s.stock_quantity,     p.stock_quantity)     END,
    min_quantity       = CASE WHEN 'min_quantity'       = ANY(v_locked) THEN p.min_quantity
                              WHEN v_min_qty IS NOT NULL                THEN v_min_qty
                              ELSE COALESCE(s.min_quantity, p.min_quantity)              END,
    primary_image_url  = CASE
      WHEN 'primary_image_url' = ANY(v_locked)        THEN p.primary_image_url
      WHEN p.primary_image_url LIKE '%imagedelivery%' THEN p.primary_image_url
      ELSE COALESCE(s.primary_image_url, p.primary_image_url)
    END,
    images             = CASE WHEN 'images'             = ANY(v_locked) THEN p.images             ELSE COALESCE(s.images,             p.images)             END,
    ncm_code           = CASE WHEN 'ncm_code'           = ANY(v_locked) THEN p.ncm_code           ELSE COALESCE(NULLIF(s.ncm_code,'00000000'), p.ncm_code)  END,
    weight_g           = CASE WHEN 'weight_g'           = ANY(v_locked) THEN p.weight_g           ELSE COALESCE(NULLIF(s.weight_g,   0), p.weight_g)   END,
    height_cm          = CASE WHEN 'height_cm'          = ANY(v_locked) THEN p.height_cm          ELSE COALESCE(NULLIF(s.height_cm,  0), p.height_cm)  END,
    width_cm           = CASE WHEN 'width_cm'           = ANY(v_locked) THEN p.width_cm           ELSE COALESCE(NULLIF(s.width_cm,   0), p.width_cm)   END,
    length_cm          = CASE WHEN 'length_cm'          = ANY(v_locked) THEN p.length_cm          ELSE COALESCE(NULLIF(s.length_cm,  0), p.length_cm)  END,
    circumference_cm   = CASE WHEN 'circumference_cm'   = ANY(v_locked) THEN p.circumference_cm   ELSE COALESCE(NULLIF(s.circumference_cm, 0), p.circumference_cm) END,
    diameter_cm        = CASE WHEN 'diameter_cm'        = ANY(v_locked) THEN p.diameter_cm        ELSE COALESCE(NULLIF(s.diameter_cm, 0), p.diameter_cm) END,
    dimensions_display = CASE WHEN 'dimensions_display' = ANY(v_locked) THEN p.dimensions_display ELSE COALESCE(s.dimensions_display, p.dimensions_display) END,
    box_length_cm      = CASE WHEN 'box_length_cm'      = ANY(v_locked) THEN p.box_length_cm      ELSE COALESCE(s.box_length_cm,      p.box_length_cm)      END,
    box_width_cm       = CASE WHEN 'box_width_cm'       = ANY(v_locked) THEN p.box_width_cm       ELSE COALESCE(s.box_width_cm,       p.box_width_cm)       END,
    box_height_cm      = CASE WHEN 'box_height_cm'      = ANY(v_locked) THEN p.box_height_cm      ELSE COALESCE(s.box_height_cm,      p.box_height_cm)      END,
    box_weight_kg      = CASE WHEN 'box_weight_kg'      = ANY(v_locked) THEN p.box_weight_kg      ELSE COALESCE(s.box_weight_kg,      p.box_weight_kg)      END,
    box_volume_cm3     = CASE WHEN 'box_volume_cm3'     = ANY(v_locked) THEN p.box_volume_cm3     ELSE COALESCE(s.box_volume_cm3,     p.box_volume_cm3)     END,
    box_quantity       = CASE WHEN 'box_quantity'       = ANY(v_locked) THEN p.box_quantity       ELSE COALESCE(s.box_quantity,       p.box_quantity)       END,
    box_inner_quantity = CASE WHEN 'box_inner_quantity' = ANY(v_locked) THEN p.box_inner_quantity ELSE COALESCE(s.box_inner_quantity, p.box_inner_quantity) END,
    brand              = CASE WHEN 'brand'              = ANY(v_locked) THEN p.brand              ELSE COALESCE(s.brand,              p.brand)              END,
    packing_type       = CASE WHEN 'packing_type'       = ANY(v_locked) THEN p.packing_type       ELSE COALESCE(s.packing_type,       p.packing_type)       END,
    repacking_type     = CASE WHEN 'repacking_type'     = ANY(v_locked) THEN p.repacking_type     ELSE COALESCE(s.repacking_type,     p.repacking_type)     END,
    capacities         = CASE WHEN 'capacities'         = ANY(v_locked) THEN p.capacities         ELSE COALESCE(s.capacities,         p.capacities)         END,
    capacity_ml        = CASE WHEN 'capacity_ml'        = ANY(v_locked) THEN p.capacity_ml        ELSE COALESCE(NULLIF(s.capacity_ml, 0), p.capacity_ml) END,
    ipi_rate           = CASE WHEN 'ipi_rate'           = ANY(v_locked) THEN p.ipi_rate           ELSE COALESCE(s.ipi_rate,           p.ipi_rate)           END,
    engraving_type     = CASE WHEN 'engraving_type'     = ANY(v_locked) THEN p.engraving_type     ELSE COALESCE(s.engraving_type,     p.engraving_type)     END,
    colors             = CASE WHEN 'colors'             = ANY(v_locked) THEN p.colors             ELSE COALESCE(s.colors,             p.colors)             END,
    combined_sizes     = CASE WHEN 'combined_sizes'     = ANY(v_locked) THEN p.combined_sizes     ELSE COALESCE(s.combined_sizes,     p.combined_sizes)     END,
    box_image          = CASE WHEN 'box_image'          = ANY(v_locked) THEN p.box_image          ELSE COALESCE(s.box_image,          p.box_image)          END,
    is_textil          = CASE WHEN 'is_textil'          = ANY(v_locked) THEN p.is_textil          ELSE COALESCE(s.is_textil,          p.is_textil)          END,
    category_id        = CASE WHEN 'category_id'        = ANY(v_locked) THEN p.category_id        ELSE COALESCE(v_cat_id, v_existing_cat, p.category_id)     END,
    padronizacao_id    = p_id,
    updated_at         = now()
  WHERE p.id = v_pid;

  INSERT INTO public.product_physical (product_id, weight_g, height_cm, width_cm, length_cm, diameter_cm, circumference_cm, capacity_ml)
  VALUES (v_pid, NULLIF(s.weight_g,0), NULLIF(s.height_cm,0), NULLIF(s.width_cm,0), NULLIF(s.length_cm,0), NULLIF(s.diameter_cm,0), NULLIF(s.circumference_cm,0), NULLIF(s.capacity_ml,0))
  ON CONFLICT (product_id) DO UPDATE SET
    weight_g         = COALESCE(public.product_physical.weight_g,         EXCLUDED.weight_g),
    height_cm        = COALESCE(public.product_physical.height_cm,        EXCLUDED.height_cm),
    width_cm         = COALESCE(public.product_physical.width_cm,         EXCLUDED.width_cm),
    length_cm        = COALESCE(public.product_physical.length_cm,        EXCLUDED.length_cm),
    diameter_cm      = COALESCE(public.product_physical.diameter_cm,      EXCLUDED.diameter_cm),
    circumference_cm = COALESCE(public.product_physical.circumference_cm, EXCLUDED.circumference_cm),
    capacity_ml      = COALESCE(public.product_physical.capacity_ml,      EXCLUDED.capacity_ml),
    updated_at       = now();

  UPDATE public.produtos_padronizacao SET status = 'promoted', product_id = v_pid, updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('success', true, 'created', v_is_new, 'product_id', v_pid);
END;
$function$;

-- fn_import_stock_from_spot
CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
 RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_stock        JSONB;
  v_processed    INTEGER := 0;
  v_updated      INTEGER := 0;
  v_created      INTEGER := 0;
  v_skipped      INTEGER := 0;
  v_errors       INTEGER := 0;
  v_bronze_closed INTEGER := 0;
  v_supplier_id  UUID;
  v_variant_id   UUID;
  v_sku          TEXT;
  v_error_skus   TEXT[] := '{}';
  v_skipped_skus TEXT[] := '{}';
BEGIN
  SELECT id INTO v_supplier_id
    FROM suppliers
   WHERE code = 'STRICKER' OR code = 'SPOT'
      OR name ILIKE '%spot%' OR name ILIKE '%stricker%'
   LIMIT 1;

  IF v_supplier_id IS NULL THEN
    RAISE EXCEPTION 'Fornecedor SPOT/Stricker não encontrado';
  END IF;

  FOR v_stock IN SELECT * FROM jsonb_array_elements(p_stocks) LOOP
    v_processed := v_processed + 1;
    v_sku := v_stock->>'Sku';

    BEGIN
      -- FIX B12: UPDATE com 6 janelas (antes tinha só 3)
      UPDATE variant_supplier_sources SET
        quantity       = COALESCE((v_stock->>'Quantity')::INTEGER, 0),
        -- Janelas 1-3 (antes existiam)
        next_quantity_1 = NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0),
        next_date_1     = NULLIF(v_stock->>'NextDate1', '')::DATE,
        next_quantity_2 = NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0),
        next_date_2     = NULLIF(v_stock->>'NextDate2', '')::DATE,
        next_quantity_3 = NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0),
        next_date_3     = NULLIF(v_stock->>'NextDate3', '')::DATE,
        -- FIX B12: Janelas 4-6 (antes ausentes)
        next_quantity_4 = NULLIF((v_stock->>'NextQuantity4')::INTEGER, 0),
        next_date_4     = NULLIF(v_stock->>'NextDate4', '')::DATE,
        next_quantity_5 = NULLIF((v_stock->>'NextQuantity5')::INTEGER, 0),
        next_date_5     = NULLIF(v_stock->>'NextDate5', '')::DATE,
        next_quantity_6 = NULLIF((v_stock->>'NextQuantity6')::INTEGER, 0),
        next_date_6     = NULLIF(v_stock->>'NextDate6', '')::DATE,
        last_synced_at = NOW(),
        sync_status    = 'synced',
        sync_error     = NULL,
        source         = 'spot_api',
        raw_data       = v_stock,
        updated_at     = NOW()
      WHERE supplier_sku = v_sku
        AND supplier_id  = v_supplier_id;

      IF FOUND THEN
        -- FIX B12: também propagar janelas 1-3 para product_variants
        UPDATE product_variants pv SET
          stock_quantity  = COALESCE((v_stock->>'Quantity')::INTEGER, 0),
          next_quantity_1 = NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0),
          next_date_1     = NULLIF(v_stock->>'NextDate1', '')::DATE,
          next_quantity_2 = NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0),
          next_date_2     = NULLIF(v_stock->>'NextDate2', '')::DATE,
          next_quantity_3 = NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0),
          next_date_3     = NULLIF(v_stock->>'NextDate3', '')::DATE,
          last_sync_at    = NOW()
        WHERE pv.supplier_sku = v_sku
          AND pv.is_active = true;

        v_updated := v_updated + 1;
      ELSE
        SELECT id INTO v_variant_id
          FROM product_variants
         WHERE sku = v_sku OR supplier_sku = v_sku
         LIMIT 1;

        IF v_variant_id IS NOT NULL THEN
          INSERT INTO variant_supplier_sources (
            organization_id, variant_id, supplier_id, supplier_sku,
            quantity, next_quantity_1, next_date_1, next_quantity_2, next_date_2,
            next_quantity_3, next_date_3, next_quantity_4, next_date_4,
            next_quantity_5, next_date_5, next_quantity_6, next_date_6,
            pack_quantity, min_qty_1, min_order_qty,
            is_active, is_preferred, priority,
            source, sync_status, last_synced_at, raw_data, sale_multiplier
          ) VALUES (
            '5db5aee1-064b-4ef4-9193-345dcd8274ea', v_variant_id, v_supplier_id, v_sku,
            COALESCE((v_stock->>'Quantity')::INTEGER, 0),
            NULLIF((v_stock->>'NextQuantity1')::INTEGER, 0), NULLIF(v_stock->>'NextDate1', '')::DATE,
            NULLIF((v_stock->>'NextQuantity2')::INTEGER, 0), NULLIF(v_stock->>'NextDate2', '')::DATE,
            NULLIF((v_stock->>'NextQuantity3')::INTEGER, 0), NULLIF(v_stock->>'NextDate3', '')::DATE,
            NULLIF((v_stock->>'NextQuantity4')::INTEGER, 0), NULLIF(v_stock->>'NextDate4', '')::DATE,
            NULLIF((v_stock->>'NextQuantity5')::INTEGER, 0), NULLIF(v_stock->>'NextDate5', '')::DATE,
            NULLIF((v_stock->>'NextQuantity6')::INTEGER, 0), NULLIF(v_stock->>'NextDate6', '')::DATE,
            1, 1, 1, true, true, 1,
            'spot_api', 'synced', NOW(), v_stock, 1
          )
          ON CONFLICT (organization_id, variant_id, supplier_id) DO UPDATE SET
            quantity        = EXCLUDED.quantity,
            next_quantity_1 = EXCLUDED.next_quantity_1, next_date_1 = EXCLUDED.next_date_1,
            next_quantity_2 = EXCLUDED.next_quantity_2, next_date_2 = EXCLUDED.next_date_2,
            next_quantity_3 = EXCLUDED.next_quantity_3, next_date_3 = EXCLUDED.next_date_3,
            next_quantity_4 = EXCLUDED.next_quantity_4, next_date_4 = EXCLUDED.next_date_4,
            next_quantity_5 = EXCLUDED.next_quantity_5, next_date_5 = EXCLUDED.next_date_5,
            next_quantity_6 = EXCLUDED.next_quantity_6, next_date_6 = EXCLUDED.next_date_6,
            last_synced_at  = NOW(),
            sync_status     = 'synced',
            raw_data        = EXCLUDED.raw_data,
            updated_at      = NOW();

          v_created := v_created + 1;
        ELSE
          v_skipped := v_skipped + 1;
          v_skipped_skus := array_append(v_skipped_skus, v_sku);
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_errors := v_errors + 1;
      v_error_skus := array_append(v_error_skus, v_sku || ': ' || SQLERRM);
      CONTINUE;
    END;
  END LOOP;

  -- Fechar ciclo de vida Bronze — só as linhas que realmente receberam este
  -- feed (stock_data presente). Linhas de SKU pai / stubs sem estoque ficam
  -- pendentes para não sumirem do radar de saúde do pipeline.
  WITH bruto AS (
    SELECT (e->>'Sku')::text AS sku, e AS dado
      FROM jsonb_array_elements(p_stocks) AS t(e)
  )
  UPDATE public.supplier_products_raw spr
     SET stock_status = 'processed'::supplier_raw_status,
         stock_processed_at = now()
    FROM bruto b
   WHERE spr.supplier_id = v_supplier_id
     AND spr.supplier_reference = b.sku
     AND spr.stock_data IS NOT NULL
     AND spr.stock_status IS DISTINCT FROM 'processed'::supplier_raw_status;
  GET DIAGNOSTICS v_bronze_closed = ROW_COUNT;

  RETURN QUERY SELECT
    v_processed, v_updated, v_created, v_skipped, v_errors,
    jsonb_build_object(
      'error_skus', to_jsonb(v_error_skus[1:10]),
      'skipped_skus_sample', to_jsonb(v_skipped_skus[1:10]),
      'supplier_id', v_supplier_id,
      'bronze_closed', v_bronze_closed,
      'fix_b12', '6_janelas_n8n_path_alinhado_com_pg_cron'
    );
END;
$function$;

-- fn_spot_direct_prices_gold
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
  base AS (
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

-- fn_asia_recover_stale_queue
CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_recovered     integer;
  v_retried       integer;
  v_mapping_stale integer;
  v_exhausted     integer;
BEGIN
  -- Teto: acima de 5 tentativas o item para de ser reenviado e registra o motivo
  UPDATE asia_image_import_queue
  SET status     = 'error',
      last_error = COALESCE(
        last_error,
        'sem resposta colhida apos ' || attempts || ' tentativas (teto de 5)'
      ),
      updated_at = NOW()
  WHERE status = 'uploading'
    AND updated_at < NOW() - INTERVAL '5 minutes'
    AND attempts >= 5;
  GET DIAGNOSTICS v_exhausted = ROW_COUNT;

  -- Reset uploading → pending (stuck > 5 min), dentro do teto
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'uploading'
    AND updated_at < NOW() - INTERVAL '5 minutes'
    AND attempts < 5;
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Retry errors transientes (≤ 2 tentativas)
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'error' AND attempts <= 2;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  -- Stale mappings
  UPDATE asia_upload_mapping SET status = 'stale'
  WHERE status = 'pending' AND created_at < NOW() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object(
    'queue_recovered', v_recovered, 'errors_retried', v_retried,
    'mapping_stale', v_mapping_stale, 'attempts_exhausted', v_exhausted
  );
END;
$function$;

-- fn_asia_run_image_cycle
CREATE OR REPLACE FUNCTION public.fn_asia_run_image_cycle(p_limit integer DEFAULT 20, p_wait_seconds integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp', 'net'
AS $function$
DECLARE
  v_lock    boolean;
  v_dispatch jsonb;
  v_harvest  jsonb;
  v_stale    jsonb;
  v_first    jsonb;
BEGIN
  v_lock := pg_try_advisory_lock(74108913);
  IF NOT v_lock THEN
    RETURN jsonb_build_object(
      'status', 'skipped_already_running',
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  END IF;

  BEGIN
    -- Colher PRIMEIRO: as respostas do ciclo anterior sao as unicas que existem.
    -- O recover marca mapping 'pending' -> 'stale', por isso nao pode vir antes.
    v_first := fn_asia_harvest_queue_batch();
    v_stale := fn_asia_recover_stale_queue();

    IF (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending') = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'no_pending', 'first_harvest', v_first, 'stale', v_stale);
    END IF;

    v_dispatch := fn_asia_dispatch_queue_batch(p_limit);

    IF (v_dispatch->>'dispatched')::int = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'dispatch_empty', 'first_harvest', v_first, 'stale', v_stale);
    END IF;

    PERFORM pg_sleep(p_wait_seconds);
    v_harvest := fn_asia_harvest_queue_batch();

    PERFORM pg_advisory_unlock(74108913);

    RETURN jsonb_build_object(
      'status',        'ok',
      'first_harvest', v_first,
      'dispatched',    v_dispatch->>'dispatched',
      'harvest',       v_harvest,
      'stale',         v_stale,
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_advisory_unlock(74108913);
    RAISE;
  END;
END;
$function$;

DO $pos$
BEGIN
  IF md5(pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure)) <> 'b684b2cd3dcf47da7956c703c0945c53' THEN RAISE EXCEPTION 'rollback: fn_xbz_stock_fast_sync_v3 nao voltou ao md5 b684b2cd3dcf47da7956c703c0945c53'; END IF;
  IF md5(pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure)) <> '71c1a961b681a1b00a5b34fd0e46ed58' THEN RAISE EXCEPTION 'rollback: fn_promote_padronizacao nao voltou ao md5 71c1a961b681a1b00a5b34fd0e46ed58'; END IF;
  IF md5(pg_get_functiondef('public.fn_import_stock_from_spot(jsonb)'::regprocedure)) <> '114453eab7466c2712bf0bf1c77baf3b' THEN RAISE EXCEPTION 'rollback: fn_import_stock_from_spot nao voltou ao md5 114453eab7466c2712bf0bf1c77baf3b'; END IF;
  IF md5(pg_get_functiondef('public.fn_spot_direct_prices_gold(jsonb)'::regprocedure)) <> 'f00dd4b7e92ce8c29be72a090b18bbc5' THEN RAISE EXCEPTION 'rollback: fn_spot_direct_prices_gold nao voltou ao md5 f00dd4b7e92ce8c29be72a090b18bbc5'; END IF;
  IF md5(pg_get_functiondef('public.fn_asia_recover_stale_queue()'::regprocedure)) <> '2c35e6778a8c94ba58d0fdd8d40b5090' THEN RAISE EXCEPTION 'rollback: fn_asia_recover_stale_queue nao voltou ao md5 2c35e6778a8c94ba58d0fdd8d40b5090'; END IF;
  IF md5(pg_get_functiondef('public.fn_asia_run_image_cycle(integer,integer)'::regprocedure)) <> '5ad8ada3a0a48653e12378703d0dca94' THEN RAISE EXCEPTION 'rollback: fn_asia_run_image_cycle nao voltou ao md5 5ad8ada3a0a48653e12378703d0dca94'; END IF;
END
$pos$;
