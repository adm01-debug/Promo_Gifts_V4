-- 20261209110000_captura_funcoes_esteira_do_banco.sql
-- Pacote F2.0 (BSG): captura, no repositorio, do corpo ATUAL em producao de 126
-- funcoes da esteira Bronze -> Prata -> Ouro que so existiam no banco (sem CREATE em
-- migration) ou estavam com corpo diferente da ultima migration (doc 17, D5).
--
-- ESTA MIGRATION E UM NO-OP EM PRODUCAO:
--   * cada CREATE OR REPLACE abaixo e o texto de pg_get_functiondef lido em producao
--     (doufsxqlfjyuvxuezpln, so SELECT, 08/12/2026) sem nenhuma alteracao;
--   * o md5 de producao de cada funcao esta no comentario acima dela; depois de aplicar,
--     md5(pg_get_functiondef) continua igual (conferido na copia local);
--   * CREATE OR REPLACE nao muda dono, grants (ACL), gatilhos nem dependencias:
--     os grants de producao ficam como estao;
--   * nenhum comportamento e trocado. Bug de corpo em producao NAO e corrigido aqui.
--
-- ATENCAO: 57 linhas dos corpos terminam em CR+LF (assim estao em producao). Nao normalize
-- o fim de linha deste arquivo (git add com core.autocrlf=input troca CRLF por LF e muda o md5).
--
-- FORA DESTA CAPTURA (corpo reescrito por PR aberta ou por migration pendente; a captura
-- do corpo atual de producao reverteria a correcao no replay):
--   fn_promote_padronizacao ........ PRs #4657, #4660, #4661, #4663, #4666
--   fn_approve_product_deactivation  PR #4669
--   calculate_seo_score ............ PR #4514
--   fn_asia_harvest_queue_batch .... PR #4497
--   fn_import_stock_from_spot ...... PR #4480
--   fn_spot_direct_prices_gold ..... PR #4544
--   fn_xbz_stock_fast_sync_v3 ...... migration 20261205150000 (na main, nao aplicada)

-- deactivate_products(uuid[])
-- md5(pg_get_functiondef) em producao: 2c5a6f9c2a59354f5dcd45c597b973d8
CREATE OR REPLACE FUNCTION public.deactivate_products(ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  UPDATE products 
  SET is_active = false
  WHERE id = ANY(ids);
END;
$function$
;

-- fn_aggregate_stock_daily(date)
-- md5(pg_get_functiondef) em producao: fa4218b537961f7ef7f31a119c9218de
CREATE OR REPLACE FUNCTION public.fn_aggregate_stock_daily(p_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET work_mem TO '64MB'
AS $function$
DECLARE
  v_upserted integer;
  v_purged   integer;
  v_baseline integer;
  v_today    date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;  -- "hoje" BR
BEGIN
  p_date := COALESCE(p_date, v_today);

  IF p_date > v_today THEN
    RAISE EXCEPTION 'fn_aggregate_stock_daily: data futura bloqueada (p_date=%, hoje_BR=%)',
                    p_date, v_today;
  END IF;

  DELETE FROM stock_daily_summary WHERE summary_date > v_today;
  GET DIAGNOSTICS v_purged = ROW_COUNT;
  IF v_purged > 0 THEN
    RAISE WARNING 'fn_aggregate_stock_daily: limpadas % entradas de datas futuras', v_purged;
  END IF;

  WITH open_close AS (
    SELECT DISTINCT ON (variant_supplier_source_id)
      variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
      FIRST_VALUE(stock_total_old) OVER w AS stock_open,
      stock_total_new AS stock_close,
      -- FIX GAP-3: LEAST(old,new) garante min correto mesmo quando estoque cai
      -- A fórmula anterior MIN(COALESCE(old,new)) pegava só old e falhava quando old>new com sync_count=1
      MIN(LEAST(COALESCE(stock_total_old, stock_total_new),
                COALESCE(stock_total_new, stock_total_old))) OVER w AS stock_min,
      MAX(GREATEST(COALESCE(stock_total_old, stock_total_new),
                   COALESCE(stock_total_new, stock_total_old))) OVER w AS stock_max,
      SUM(COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0)) OVER w AS net_change,
      SUM(GREATEST(0, -(COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0)))) OVER w AS units_depleted,
      SUM(GREATEST(0,   COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0)))  OVER w AS units_restocked,
      BOOL_OR(COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0) > 0) OVER w AS restock_detected,
      SUM(CASE WHEN COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0) > 0 THEN 1 ELSE 0 END) OVER w AS restock_count,
      MAX(CASE WHEN COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0) > 0
               THEN COALESCE(stock_main_delta,0) + COALESCE(stock_other_delta,0) ELSE 0 END) OVER w AS restock_quantity,
      BOOL_OR(COALESCE(cost_price_delta,0) <> 0) OVER w AS price_changed,
      FIRST_VALUE(cost_price_old) OVER w AS cost_price_open,
      cost_price_new AS cost_price_close,
      COUNT(*) OVER w AS sync_count
    FROM stock_snapshots
    WHERE (captured_at AT TIME ZONE 'America/Sao_Paulo')::date = p_date   -- BUCKETING POR DATA BR
      AND variant_supplier_source_id IS NOT NULL
      AND variant_supplier_source_id::text NOT LIKE '%-99999-%'
    WINDOW w AS (PARTITION BY variant_supplier_source_id ORDER BY captured_at
                 ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)
    ORDER BY variant_supplier_source_id, captured_at DESC
  )
  INSERT INTO stock_daily_summary (
    variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
    summary_date, stock_open, stock_close, stock_min, stock_max, net_change,
    units_depleted, units_restocked, restock_detected, restock_quantity, restock_count,
    restock_zero_to_positive,
    cost_price_open, cost_price_close, price_changed, sync_count
  )
  SELECT
    variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
    p_date, stock_open, stock_close, stock_min, stock_max, net_change,
    units_depleted::int, units_restocked::int,
    restock_detected, restock_quantity::int, restock_count::smallint,
    (COALESCE(stock_open,0) = 0 AND COALESCE(stock_close,0) > 0),
    cost_price_open, cost_price_close, price_changed, sync_count::smallint
  FROM open_close
  ON CONFLICT (variant_supplier_source_id, summary_date) DO UPDATE SET
    stock_close               = EXCLUDED.stock_close,
    stock_min                 = LEAST(stock_daily_summary.stock_min, EXCLUDED.stock_min),
    stock_max                 = GREATEST(stock_daily_summary.stock_max, EXCLUDED.stock_max),
    net_change                = EXCLUDED.net_change,
    units_depleted            = EXCLUDED.units_depleted,
    units_restocked           = EXCLUDED.units_restocked,
    restock_detected          = EXCLUDED.restock_detected,
    restock_quantity          = EXCLUDED.restock_quantity,
    restock_count             = EXCLUDED.restock_count,
    restock_zero_to_positive  = (COALESCE(stock_daily_summary.stock_open,0) = 0
                                  AND COALESCE(EXCLUDED.stock_close,0) > 0),
    cost_price_close          = EXCLUDED.cost_price_close,
    price_changed             = EXCLUDED.price_changed,
    sync_count                = EXCLUDED.sync_count;
  GET DIAGNOSTICS v_upserted = ROW_COUNT;

  WITH missing AS (
    SELECT vss.id, vss.supplier_id, vss.supplier_branch_id, vss.variant_id,
           pv.product_id, vss.quantity AS cur_stock, vss.cost_price
    FROM variant_supplier_sources vss
    JOIN product_variants pv ON pv.id = vss.variant_id AND pv.is_active = true
    WHERE vss.is_active = true
      AND NOT EXISTS (
        SELECT 1 FROM stock_daily_summary sd
        WHERE sd.variant_supplier_source_id = vss.id AND sd.summary_date = p_date
      )
  )
  INSERT INTO stock_daily_summary (
    variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
    summary_date, stock_open, stock_close, stock_min, stock_max, net_change,
    units_depleted, units_restocked, restock_detected, restock_quantity, restock_count,
    restock_zero_to_positive,
    cost_price_open, cost_price_close, price_changed, sync_count
  )
  SELECT id, supplier_id, supplier_branch_id, variant_id, product_id,
    p_date, cur_stock, cur_stock, cur_stock, cur_stock,
    0, 0, 0, false, 0, 0,
    false,
    cost_price, cost_price, false, 1
  FROM missing
  ON CONFLICT (variant_supplier_source_id, summary_date) DO NOTHING;
  GET DIAGNOSTICS v_baseline = ROW_COUNT;

  RETURN jsonb_build_object(
    'date', p_date, 'executed_at', NOW(),
    'version', 'v5_sp_tz_minmax_fix',
    'sentinel_guard', 'xbz_99999_excluded_from_deltas',
    'snapshots_purged', v_purged,
    'baseline_inserted', v_baseline,
    'summaries_upserted', v_upserted
  );
END;
$function$
;

-- fn_apply_auto_tag_rules(uuid)
-- md5(pg_get_functiondef) em producao: 51e0274c25367d082d41f35b10937a95
CREATE OR REPLACE FUNCTION public.fn_apply_auto_tag_rules(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product        products%ROWTYPE;
  v_rule           RECORD;
  v_tag_id         uuid;
  v_matches        boolean;
  v_added          integer := 0;
  v_skipped        integer := 0;
  v_cat_name       text;
  v_material_names text;
  v_technique_text text;
  v_price          numeric;
BEGIN
  SELECT * INTO v_product FROM products WHERE id = p_product_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'product_not_found');
  END IF;

  SELECT LOWER(c.name) INTO v_cat_name FROM categories c WHERE c.id = v_product.category_id;

  SELECT LOWER(string_agg(mt.name, ' | ')) INTO v_material_names
  FROM product_materials pm JOIN material_types mt ON mt.id = pm.material_id
  WHERE pm.product_id = p_product_id;

  SELECT LOWER(string_agg(te.value, ' | ')) INTO v_technique_text
  FROM product_print_positions ppp,
       LATERAL jsonb_array_elements_text(
         CASE WHEN jsonb_typeof(ppp.technique_list) = 'array' THEN ppp.technique_list ELSE '[]'::jsonb END
       ) AS te(value)
  WHERE ppp.product_id = p_product_id;

  -- Preço: usar cost_price, fallback para suggested_price
  v_price := COALESCE(v_product.cost_price, v_product.suggested_price);

  FOR v_rule IN
    SELECT * FROM auto_tag_rules WHERE is_active = true ORDER BY priority, rule_name
  LOOP
    v_matches := false;

    CASE v_rule.rule_type
      WHEN 'keyword' THEN
        IF v_rule.condition_operator = 'contains' THEN
          v_matches := (
            LOWER(COALESCE(v_product.name,               '')) ILIKE '%' || LOWER(v_rule.condition_value) || '%'
            OR LOWER(COALESCE(v_product.description,     '')) ILIKE '%' || LOWER(v_rule.condition_value) || '%'
            OR LOWER(COALESCE(v_product.short_description,'')) ILIKE '%' || LOWER(v_rule.condition_value) || '%'
          );
        END IF;
      WHEN 'material' THEN
        IF v_rule.condition_operator = 'contains' AND v_material_names IS NOT NULL THEN
          v_matches := v_material_names ILIKE '%' || LOWER(v_rule.condition_value) || '%';
        END IF;
      WHEN 'category' THEN
        IF v_rule.condition_operator = 'contains' AND v_cat_name IS NOT NULL THEN
          v_matches := v_cat_name ILIKE '%' || LOWER(v_rule.condition_value) || '%';
        END IF;
      WHEN 'technique' THEN
        IF v_rule.condition_operator = 'contains' AND v_technique_text IS NOT NULL THEN
          v_matches := v_technique_text ILIKE '%' || LOWER(v_rule.condition_value) || '%';
        END IF;
      WHEN 'price' THEN
        IF v_price IS NOT NULL THEN
          CASE v_rule.condition_operator
            WHEN 'less_than'    THEN v_matches := v_price <  v_rule.condition_value::numeric;
            WHEN 'greater_than' THEN v_matches := v_price >  v_rule.condition_value::numeric;
            WHEN 'between'      THEN v_matches := v_price BETWEEN v_rule.condition_value::numeric AND v_rule.condition_value_max::numeric;
            ELSE NULL;
          END CASE;
        END IF;
      WHEN 'stock' THEN
        IF v_product.stock_quantity IS NOT NULL THEN
          CASE v_rule.condition_operator
            WHEN 'greater_than' THEN v_matches := v_product.stock_quantity >  v_rule.condition_value::integer;
            WHEN 'equals'       THEN v_matches := v_product.stock_quantity =  v_rule.condition_value::integer;
            WHEN 'less_than'    THEN v_matches := v_product.stock_quantity <  v_rule.condition_value::integer;
            ELSE NULL;
          END CASE;
        END IF;
      ELSE NULL;
    END CASE;

    IF v_matches THEN
      SELECT id INTO v_tag_id FROM tags WHERE slug = v_rule.tag_slug AND is_active = true LIMIT 1;
      IF v_tag_id IS NOT NULL THEN
        INSERT INTO product_tags (product_id, tag_id, created_at)
        VALUES (p_product_id, v_tag_id, now())
        ON CONFLICT (product_id, tag_id) DO NOTHING;
        IF FOUND THEN v_added := v_added + 1; ELSE v_skipped := v_skipped + 1; END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'product_id', p_product_id,
    'tags_added', v_added, 'tags_skipped', v_skipped);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'product_id', p_product_id, 'error', SQLERRM);
END;
$function$
;

-- fn_apply_supplier_flag_tags(uuid)
-- md5(pg_get_functiondef) em producao: 0b6665c93cd17cd6afbeadda303ec087
CREATE OR REPLACE FUNCTION public.fn_apply_supplier_flag_tags(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_raw      RECORD;
  v_catalogs text;
  v_added    integer := 0;
  v_rows     integer;
BEGIN
  FOR v_raw IN
    SELECT spr.raw_data
    FROM supplier_products_raw spr
    WHERE spr.product_id = p_product_id
      AND spr.status = 'processed'
  LOOP
    v_catalogs := LOWER(COALESCE(v_raw.raw_data->>'Catalogs', ''));

    -- IsStockOut → sob-encomenda
    IF (v_raw.raw_data->>'IsStockOut' = 'true') THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug = 'sob-encomenda' AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- NewProduct → lancamento + novidades-spot
    IF (v_raw.raw_data->>'NewProduct' = 'true') THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug IN ('lancamento','novidades-spot') AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- Our Nature → our-nature + sustentavel + eco-friendly
    IF v_catalogs ILIKE '%our nature%' THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug IN ('our-nature','sustentavel','eco-friendly') AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- Novidades → lancamento + novidades-spot
    IF v_catalogs ILIKE '%novidades%' THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug IN ('lancamento','novidades-spot') AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- Últimas Chegadas → ultimas-chegadas
    IF v_catalogs ILIKE '%timas chegadas%' THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug = 'ultimas-chegadas' AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- TimeVaiBrasil → time-vai-brasil
    IF v_catalogs ILIKE '%timevai%' OR v_catalogs ILIKE '%time vai%' THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug = 'time-vai-brasil' AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- PvcFree → pvc-free
    IF (v_raw.raw_data->>'PvcFree' = 'true') THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug = 'pvc-free' AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- NoReplenishment → sem-reposicao
    IF (v_raw.raw_data->>'NoReplenishment' = 'true') THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug = 'sem-reposicao' AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

    -- IsSeasonal → sazonal
    IF (v_raw.raw_data->>'IsSeasonal' = 'true') THEN
      INSERT INTO product_tags (product_id, tag_id)
      SELECT p_product_id, id FROM tags WHERE slug = 'sazonal' AND is_active = true
      ON CONFLICT (product_id, tag_id) DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_added := v_added + v_rows;
    END IF;

  END LOOP;

  RETURN jsonb_build_object('success', true, 'product_id', p_product_id, 'added', v_added);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'product_id', p_product_id, 'error', SQLERRM);
END;
$function$
;

-- fn_asia_complete_image_upload_batch(jsonb)
-- md5(pg_get_functiondef) em producao: 4fa4d2c2152c72833e04a57b2ceae24d
CREATE OR REPLACE FUNCTION public.fn_asia_complete_image_upload_batch(p_uploads jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_item jsonb;
  v_q    RECORD;
  v_ok   INT := 0;
  v_err  INT := 0;
BEGIN
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_uploads)
  LOOP
    BEGIN
      SELECT * INTO v_q FROM public.asia_image_import_queue
      WHERE id = (v_item->>'queue_id')::uuid;

      IF NOT FOUND THEN v_err := v_err + 1; CONTINUE; END IF;

      INSERT INTO public.product_images (
        product_id, cloudflare_image_id, url_cdn, url_original, filename,
        image_type, is_primary, display_order, source_supplier, is_active, organization_id
      )
      VALUES (
        v_q.product_id, v_item->>'cf_image_id', v_item->>'cf_url_cdn',
        v_q.url_original, v_item->>'cf_filename',
        v_q.image_type, v_q.image_type = 'main', v_q.display_order,
        'ASIA', true, '5db5aee1-064b-4ef4-9193-345dcd8274ea'
      )
      ON CONFLICT (cloudflare_image_id) DO UPDATE SET
        url_cdn    = EXCLUDED.url_cdn,
        filename   = EXCLUDED.filename,
        updated_at = now();

      -- PATCH: atualizar primary_image_url mesmo quando é URL externa
      IF v_q.image_type = 'main' THEN
        UPDATE public.products
        SET primary_image_url = v_item->>'cf_url_cdn', updated_at = now()
        WHERE id = v_q.product_id
          AND (primary_image_url IS NULL
               OR primary_image_url NOT LIKE '%imagedelivery%');
      END IF;

      UPDATE public.asia_image_import_queue
      SET status              = 'done',
          cloudflare_image_id = v_item->>'cf_image_id',
          cf_url_cdn          = v_item->>'cf_url_cdn',
          cf_filename         = v_item->>'cf_filename',
          updated_at          = now()
      WHERE id = (v_item->>'queue_id')::uuid;

      v_ok := v_ok + 1;

    EXCEPTION WHEN OTHERS THEN
      v_err := v_err + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object('ok', v_ok, 'err', v_err, 'ts', now());
END;
$function$
;

-- fn_asia_complete_image_upload(uuid,text,text,text,integer,integer)
-- md5(pg_get_functiondef) em producao: 734701bec2372329c01b9aa92d983693
CREATE OR REPLACE FUNCTION public.fn_asia_complete_image_upload(p_queue_id uuid, p_cf_image_id text, p_cf_filename text, p_cf_url_cdn text, p_cf_width integer DEFAULT NULL::integer, p_cf_height integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_q   RECORD;
  v_img UUID;
BEGIN
  SELECT * INTO v_q FROM public.asia_image_import_queue WHERE id = p_queue_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'queue_item_not_found');
  END IF;

  BEGIN
    INSERT INTO public.product_images (
      product_id, variant_id, cloudflare_image_id, url_cdn, url_original, filename,
      image_type, is_primary, display_order, source_supplier,
      width_px, height_px, is_active, organization_id
    )
    VALUES (
      v_q.product_id, v_q.variant_id,
      p_cf_image_id, p_cf_url_cdn, v_q.url_original, p_cf_filename,
      v_q.image_type, v_q.image_type = 'main', v_q.display_order, 'ASIA',
      p_cf_width, p_cf_height, true, '5db5aee1-064b-4ef4-9193-345dcd8274ea'
    )
    ON CONFLICT (product_id, filename)
      WHERE (is_active = true AND filename IS NOT NULL)
    DO UPDATE SET
      cloudflare_image_id = EXCLUDED.cloudflare_image_id,
      url_cdn             = EXCLUDED.url_cdn,
      url_original        = EXCLUDED.url_original,
      variant_id          = COALESCE(product_images.variant_id, EXCLUDED.variant_id),
      display_order       = EXCLUDED.display_order,
      width_px            = COALESCE(EXCLUDED.width_px,  product_images.width_px),
      height_px           = COALESCE(EXCLUDED.height_px, product_images.height_px),
      updated_at          = now()
    RETURNING id INTO v_img;
  EXCEPTION WHEN unique_violation THEN
    SELECT id INTO v_img FROM public.product_images
    WHERE cloudflare_image_id = p_cf_image_id AND is_active = true LIMIT 1;
  END;

  -- PATCH: atualizar primary_image_url mesmo quando já é URL externa (não CF)
  IF v_q.image_type = 'main' THEN
    UPDATE public.products
    SET primary_image_url = p_cf_url_cdn, updated_at = now()
    WHERE id = v_q.product_id
      AND (primary_image_url IS NULL
           OR primary_image_url NOT LIKE '%imagedelivery%');
  END IF;

  UPDATE public.asia_image_import_queue
  SET status              = 'done',
      cloudflare_image_id = p_cf_image_id,
      cf_url_cdn          = p_cf_url_cdn,
      cf_filename         = p_cf_filename,
      updated_at          = now()
  WHERE id = p_queue_id;

  RETURN jsonb_build_object('ok', true, 'image_id', v_img, 'cf_image_id', p_cf_image_id);
END;
$function$
;

-- fn_asia_enqueue_primary_url_images()
-- md5(pg_get_functiondef) em producao: 6acd9c6ea24569f399b8243ffefe0cb3
CREATE OR REPLACE FUNCTION public.fn_asia_enqueue_primary_url_images()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inserted integer;
BEGIN
  INSERT INTO asia_image_import_queue (
    codigo_pai,
    url_original,
    cf_image_id_canonical,
    image_type,
    display_order,
    product_id,
    status
  )
  SELECT
    lower(regexp_replace(p.supplier_reference, '[^a-zA-Z0-9]', '', 'g')) AS codigo_pai,
    p.primary_image_url                                                    AS url_original,
    'asia-' || lower(regexp_replace(p.supplier_reference, '[^a-zA-Z0-9]', '', 'g')) || '-01'
                                                                           AS cf_image_id_canonical,
    'main'                                                                 AS image_type,
    1                                                                      AS display_order,
    p.id                                                                   AS product_id,
    'pending'
  FROM products p
  WHERE p.supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'
    AND p.is_active = true
    AND p.primary_image_url IS NOT NULL
    AND p.primary_image_url NOT LIKE '%imagedelivery%'
    AND NOT EXISTS (
      SELECT 1 FROM asia_image_import_queue q
      WHERE q.product_id = p.id
        AND q.status != 'done'
    )
  ON CONFLICT (url_original) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'ts',       now()
  );
END;
$function$
;

-- fn_asia_enqueue_videos()
-- md5(pg_get_functiondef) em producao: 35b88588f4f2c4080a727b4f396fad49
CREATE OR REPLACE FUNCTION public.fn_asia_enqueue_videos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enfileirados int := 0;
BEGIN
  INSERT INTO video_import_queue (
    youtube_id,
    youtube_url,
    source_supplier,
    product_references,
    status
  )
  SELECT DISTINCT ON (pv.source_youtube_id)
    pv.source_youtube_id                AS youtube_id,
    pv.url_original                     AS youtube_url,
    'asia'                              AS source_supplier,
    ARRAY[p.supplier_reference]         AS product_references,
    'pending'                           AS status
  FROM product_videos pv
  JOIN products p ON p.id = pv.product_id
  WHERE pv.source_supplier = 'ASIA'
    AND pv.cloudflare_status = 'youtube'
    AND pv.source_youtube_id IS NOT NULL
    AND p.supplier_reference IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM video_import_queue viq
      WHERE viq.youtube_id = pv.source_youtube_id
        AND viq.source_supplier = 'asia'
    )
  ORDER BY pv.source_youtube_id, pv.created_at ASC;

  GET DIAGNOSTICS v_enfileirados = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok',            true,
    'enfileirados',  v_enfileirados,
    'fila_pendente', (SELECT COUNT(*) FROM video_import_queue
                       WHERE source_supplier = 'asia' AND status = 'pending')
  );
END;
$function$
;

-- fn_asia_enrich_parent(uuid,text)
-- md5(pg_get_functiondef) em producao: 504d7290f2f2ed5c9bea7ae6db3a14fd
CREATE OR REPLACE FUNCTION public.fn_asia_enrich_parent(p_supplier_id uuid, p_parent_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_raw jsonb; v_asia jsonb; v_asia_prop jsonb; v_n int;
  v_h numeric; v_w numeric; v_l numeric;
  v_cap_raw text; v_cap_ml int;
BEGIN
  SELECT (SELECT raw_data FROM public.supplier_products_raw WHERE id = pv.raw_id)
    INTO v_raw
  FROM public.produtos_padronizacao_variantes pv
  WHERE pv.supplier_id = p_supplier_id
    AND pv.parent_reference = p_parent_reference
    AND pv.raw_id IS NOT NULL
  ORDER BY length((SELECT raw_data::text FROM public.supplier_products_raw WHERE id = pv.raw_id)) DESC NULLS LAST, pv.raw_id
  LIMIT 1;

  IF v_raw IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'sem_representante', 'parent', p_parent_reference);
  END IF;

  v_asia := public.fn_parse_asia_properties(
    COALESCE(v_raw->'propriedades', '{}'::jsonb),
    COALESCE(public.fn_safe_num(v_raw->>'altura'), 0),
    COALESCE(public.fn_safe_num(v_raw->>'largura'), 0),
    COALESCE(public.fn_safe_num(v_raw->>'comprimento'), 0),
    COALESCE(public.fn_safe_num(v_raw->>'peso'), 0),
    v_raw->>'origem_faturamento');

  v_asia_prop := public.fn_parse_asia_properties(
    COALESCE(v_raw->'propriedades', '{}'::jsonb), 0, 0, 0, 0, v_raw->>'origem_faturamento');

  -- PATCH: usar fn_safe_num para proteger casts diretos de dims
  v_h := COALESCE(public.fn_safe_num(v_asia_prop->>'height_cm'), public.fn_safe_num(v_asia->>'height_cm'));
  v_w := COALESCE(public.fn_safe_num(v_asia_prop->>'width_cm'),  public.fn_safe_num(v_asia->>'width_cm'));
  v_l := COALESCE(public.fn_safe_num(v_asia_prop->>'length_cm'), public.fn_safe_num(v_asia->>'length_cm'));

  -- PATCH: capacidade — tomar só 1ª parte antes de "/" para tratar "14,4/7,5L"
  v_cap_raw := lower(split_part(COALESCE(
     v_raw->'atributos'->'capacidade'->>'value',
     v_raw->'atributos'->'capacidade'->>'valor',
     v_raw->'atributos'->'volume-litros'->>'value',
     v_raw->'atributos'->'volume-litros'->>'valor',
     v_raw->'propriedades'->>'volume',
     v_raw->'propriedades'->>'capacidade',
     ''), '/', 1));   -- <-- PATCH: só parte antes de "/"

  v_cap_ml := CASE
     WHEN v_cap_raw ~ 'ml' THEN
       NULLIF(regexp_replace(v_cap_raw, '[^0-9]', '', 'g'), '')::int
     WHEN v_cap_raw ~ 'l'  THEN
       round(NULLIF(replace(regexp_replace(v_cap_raw, '[^0-9,\.]', '', 'g'), ',', '.'), '')::numeric * 1000)::int
     ELSE NULL END;

  UPDATE public.produtos_padronizacao SET
    description        = COALESCE(NULLIF(v_raw->>'descricao', ''), description),
    short_description  = COALESCE(LEFT(NULLIF(v_raw->>'descricao', ''), 300), short_description),
    images             = CASE WHEN jsonb_typeof(v_raw->'galeria') = 'array'
                               AND jsonb_array_length(v_raw->'galeria') > 0
                              THEN v_raw->'galeria' ELSE images END,
    height_cm          = COALESCE(v_h, height_cm),
    width_cm           = COALESCE(v_w, width_cm),
    length_cm          = COALESCE(v_l, length_cm),
    weight_g           = COALESCE((v_asia->>'weight_g')::int, weight_g),
    box_length_cm      = COALESCE(public.fn_safe_num(v_asia->>'box_length_cm'), box_length_cm),
    box_width_cm       = COALESCE(public.fn_safe_num(v_asia->>'box_width_cm'),  box_width_cm),
    box_height_cm      = COALESCE(public.fn_safe_num(v_asia->>'box_height_cm'), box_height_cm),
    box_weight_kg      = COALESCE(public.fn_safe_num(v_asia->>'box_weight_kg'), box_weight_kg),
    box_quantity       = COALESCE((v_asia->>'box_quantity')::int, box_quantity),
    packing_type       = COALESCE(v_asia->>'packing_type', packing_type),
    capacity_ml        = COALESCE(v_cap_ml, (v_asia->>'capacity_ml')::int, capacity_ml),
    dimensions_display = COALESCE(NULLIF(v_raw->'propriedades'->>'dimensao-do-produto', ''),
                                  NULLIF(v_raw->'propriedades'->>'dimensao-produto', ''), dimensions_display),
    updated_at = now()
  WHERE supplier_id = p_supplier_id AND supplier_reference = p_parent_reference;

  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('success', v_n > 0, 'parent', p_parent_reference, 'rows', v_n,
                            'dims_cm', jsonb_build_object('h', v_h, 'w', v_w, 'l', v_l),
                            'capacity_ml', v_cap_ml);
END;
$function$
;

-- fn_asia_find_not_found(jsonb)
-- md5(pg_get_functiondef) em producao: 88fd6fe64077ce45e39ae3a45c3930d0
CREATE OR REPLACE FUNCTION public.fn_asia_find_not_found(p_skus jsonb)
 RETURNS TABLE(api_sku text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_item jsonb; v_sku text; v_found boolean;
BEGIN
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_skus) LOOP
    v_sku := trim(v_item->>'sku');
    IF v_sku IS NULL OR v_sku = '' THEN CONTINUE; END IF;
    SELECT EXISTS(
      SELECT 1 FROM product_variants pv
      JOIN products p ON p.id=pv.product_id
      WHERE p.supplier_id='d2734e23-d633-4819-bb15-e51aa44e2118'
        AND (pv.supplier_sku = v_sku OR pv.sku = 'ASIA-' || v_sku)
      LIMIT 1
    ) INTO v_found;
    IF NOT v_found THEN
      api_sku := v_sku;
      RETURN NEXT;
    END IF;
  END LOOP;
END;
$function$
;

-- fn_asia_fix_multi_main_images()
-- md5(pg_get_functiondef) em producao: e6f80d2f1d4290bac42007e659fce10f
CREATE OR REPLACE FUNCTION public.fn_asia_fix_multi_main_images()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_demovidos   int  := 0;
  v_atualizados int  := 0;
BEGIN
  -- Política canônica:
  --   A imagem MAIN que FICA é a que tem cloudflare_image_id = 'asia-' || lower(supplier_reference) || '-01'
  --   As demais main images (cor-específicas) são rebaixadas para 'gallery'
  --
  -- Para produtos onde a imagem '-01' NÃO existe, mantém a de menor display_order
  -- (tie-breaker: menor cf_id alfabético)

  WITH
  -- Identificar produtos com múltiplas main images
  multi_main AS (
    SELECT pi.product_id
    FROM product_images pi
    JOIN products p ON p.id = pi.product_id
    WHERE p.supplier_id = v_supplier_id
      AND pi.image_type = 'main' AND pi.is_active = true
    GROUP BY pi.product_id
    HAVING COUNT(*) > 1
  ),
  -- Para cada produto, determinar qual é o canônico (keeper)
  canonical AS (
    SELECT DISTINCT ON (pi.product_id)
      pi.product_id,
      pi.id AS keeper_id,
      pi.cloudflare_image_id AS keeper_cf_id
    FROM product_images pi
    JOIN products p ON p.id = pi.product_id
    JOIN multi_main mm ON mm.product_id = pi.product_id
    WHERE pi.image_type = 'main' AND pi.is_active = true
    ORDER BY
      pi.product_id,
      -- Prioridade 1: o que termina em '-01' (padrão da API)
      CASE WHEN pi.cloudflare_image_id = 'asia-' || lower(p.supplier_reference) || '-01' THEN 0 ELSE 1 END,
      -- Prioridade 2: menor display_order
      pi.display_order,
      -- Prioridade 3: CF ID alfabético (tie-breaker determinístico)
      pi.cloudflare_image_id
  )
  -- Rebaixar todos os NON-canonical de main → gallery
  UPDATE product_images pi
  SET image_type  = 'gallery',
      updated_at  = now()
  FROM canonical c
  WHERE pi.product_id = c.product_id
    AND pi.id        <> c.keeper_id
    AND pi.image_type = 'main'
    AND pi.is_active  = true;

  GET DIAGNOSTICS v_demovidos = ROW_COUNT;

  -- Atualizar primary_image_url nos produtos para o canonical CF URL
  WITH canonical2 AS (
    SELECT DISTINCT ON (pi.product_id)
      pi.product_id,
      'https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/' || pi.cloudflare_image_id || '/public' AS canonical_url
    FROM product_images pi
    JOIN products p ON p.id = pi.product_id
    WHERE p.supplier_id = v_supplier_id
      AND pi.image_type = 'main' AND pi.is_active = true
      AND p.primary_image_url NOT ILIKE '%' || pi.cloudflare_image_id || '%'
    ORDER BY pi.product_id, pi.display_order, pi.cloudflare_image_id
  )
  UPDATE products p
  SET primary_image_url = c2.canonical_url, updated_at = now()
  FROM canonical2 c2
  WHERE p.id = c2.product_id;

  GET DIAGNOSTICS v_atualizados = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok', true,
    'imagens_demovidas_para_gallery', v_demovidos,
    'produtos_primary_url_atualizado', v_atualizados,
    'executado_em', now()
  );
END;
$function$
;

-- fn_asia_import_youtube_videos()
-- md5(pg_get_functiondef) em producao: 1f8de05a091aeacf4fdff0b93243b9af
CREATE OR REPLACE FUNCTION public.fn_asia_import_youtube_videos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id  uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_org_id       uuid := '5db5aee1-064b-4ef4-9193-345dcd8274ea';
  v_inserted     int  := 0;
  v_skipped      int  := 0;
  v_no_product   int  := 0;
  v_error_url    int  := 0;
  v_rec          record;
  v_yt_id        text;
  v_product_id   uuid;
  v_codigo       text;
BEGIN
  FOR v_rec IN
    SELECT DISTINCT
      -- FIX P2: usa codigo do site_data; se NULL, extrai do supplier_sku removendo sufixo de cor
      COALESCE(
        NULLIF(upper(spr.site_data->>'codigo'), ''),
        upper(regexp_replace(spr.supplier_sku, '-[^-]+$', ''))
      ) AS codigo,
      url_elem AS embed_url
    FROM supplier_products_raw spr
    CROSS JOIN LATERAL jsonb_array_elements_text(spr.site_data->'video_embed_urls') AS url_elem
    WHERE spr.supplier_id = v_supplier_id
      AND spr.site_data ? 'video_embed_urls'
      AND jsonb_array_length(spr.site_data->'video_embed_urls') > 0
      AND url_elem <> ''   -- FIX P1: ignora strings vazias cedo
  LOOP
    -- FIX P1: extrai ID de /embed/ OU de /shorts/
    v_yt_id := COALESCE(
      substring(v_rec.embed_url FROM '/embed/([a-zA-Z0-9_-]{11})'),
      substring(v_rec.embed_url FROM '/shorts/([a-zA-Z0-9_-]{11})')
    );

    IF v_yt_id IS NULL OR v_yt_id = '' THEN
      v_error_url := v_error_url + 1;
      CONTINUE;
    END IF;

    v_codigo := v_rec.codigo;

    SELECT p.id INTO v_product_id
    FROM products p
    WHERE p.supplier_id = v_supplier_id
      AND upper(p.supplier_reference) = v_codigo
    LIMIT 1;

    IF v_product_id IS NULL THEN
      v_no_product := v_no_product + 1;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM product_videos pv
      WHERE pv.product_id       = v_product_id
        AND pv.source_youtube_id = v_yt_id
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO product_videos (
      product_id, cloudflare_video_id, url_stream, url_thumbnail,
      url_original, source_youtube_id, cloudflare_status, video_type,
      is_primary, display_order, source_supplier, organization_id,
      is_active, created_at, updated_at
    ) VALUES (
      v_product_id, v_yt_id, v_rec.embed_url,
      'https://img.youtube.com/vi/' || v_yt_id || '/hqdefault.jpg',
      v_rec.embed_url, v_yt_id, 'youtube', 'promo',
      true, 1, 'ASIA', v_org_id, true, now(), now()
    );
    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true, 'inserted', v_inserted, 'skipped', v_skipped,
    'no_product', v_no_product, 'error_url', v_error_url, 'ts', now()
  );
END;
$function$
;

-- fn_asia_link_video(uuid,text,text,text,text,text,integer)
-- md5(pg_get_functiondef) em producao: 612b2cbbb47ddf7a2d3beee52b5ffee0
CREATE OR REPLACE FUNCTION public.fn_asia_link_video(p_queue_id uuid, p_youtube_id text, p_cf_stream_uid text, p_url_hls text, p_url_thumbnail text, p_url_embed text, p_duration_seconds integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated    int;
  v_pid        uuid;
  -- FIXED 2026-06-14: accountHash correto (era cd0f4eee...)
  v_cf_sub     CONSTANT text := 'customer-ksi0mrlcw6rwzezz';
  v_hls        text;
  v_thumbnail  text;
  v_embed      text;
BEGIN
  v_hls       := 'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/manifest/video.m3u8';
  v_thumbnail := 'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/thumbnails/thumbnail.jpg';
  v_embed     := 'https://iframe.cloudflarestream.com/' || p_cf_stream_uid;

  -- 1. product_videos: youtube → ready (pode afetar múltiplos produtos)
  UPDATE product_videos
  SET
    cloudflare_video_id = p_cf_stream_uid,
    url_stream          = v_embed,
    url_hls             = v_hls,
    url_thumbnail       = v_thumbnail,
    cloudflare_status   = 'ready',
    duration_seconds    = COALESCE(p_duration_seconds, duration_seconds),
    uploaded_at         = now(),
    updated_at          = now()
  WHERE source_youtube_id = p_youtube_id
    AND source_supplier   = 'ASIA'
    AND is_active         = true;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- 2. Atualizar products.videos cache para CADA produto afetado
  FOR v_pid IN
    SELECT DISTINCT product_id FROM product_videos
    WHERE source_youtube_id = p_youtube_id
      AND source_supplier   = 'ASIA'
      AND is_active         = true
  LOOP
    UPDATE products
    SET
      videos = (
        SELECT jsonb_agg(
          CASE
            WHEN entry->>'youtube_id' = p_youtube_id THEN
              jsonb_build_object(
                'id',         (SELECT id::text FROM product_videos
                               WHERE source_youtube_id = p_youtube_id
                                 AND source_supplier = 'ASIA'
                                 AND product_id = v_pid LIMIT 1),
                'youtube_id', p_youtube_id,
                'cf_uid',     p_cf_stream_uid,
                'embed_url',  v_embed,
                'hls_url',    v_hls,
                'thumbnail',  v_thumbnail,
                'watch_url',  entry->>'watch_url',
                'is_primary', (entry->>'is_primary')::boolean,
                'title',      entry->>'title',
                'plataforma', 'cloudflare_stream',
                'duration_s', p_duration_seconds
              )
            ELSE entry
          END
          ORDER BY (entry->>'is_primary')::boolean DESC NULLS LAST
        )
        FROM jsonb_array_elements(videos) AS entry
      ),
      updated_at = now()
    WHERE id = v_pid
      AND videos IS NOT NULL
      AND jsonb_array_length(videos) > 0;
  END LOOP;

  -- 3. video_import_queue: linked
  UPDATE video_import_queue
  SET
    cloudflare_video_id         = p_cf_stream_uid,
    cloudflare_hls              = v_hls,
    cloudflare_thumbnail        = v_thumbnail,
    cloudflare_embed            = v_embed,
    cloudflare_duration_seconds = p_duration_seconds,
    status                      = 'linked',
    completed_at                = now()
  WHERE id = p_queue_id;

  RETURN jsonb_build_object(
    'ok',             true,
    'youtube_id',     p_youtube_id,
    'cf_stream_uid',  p_cf_stream_uid,
    'videos_updated', v_updated
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$function$
;

-- fn_asia_monitor_variants()
-- md5(pg_get_functiondef) em producao: d115951359b187422f802e348f135029
CREATE OR REPLACE FUNCTION public.fn_asia_monitor_variants()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id       uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_baseline_inativas int  := 26;   -- estado intencional após limpeza 2026-06-08
  v_limite_alerta     int  := 40;   -- 54% acima do baseline = investigar
  v_inativas          int;
  v_ativas            int;
  v_stock_neg         int;
  v_sem_sku           int;
  v_dup_sku           int;
  v_alert             boolean := false;
  v_msgs              text[]  := '{}';
BEGIN
  SELECT COUNT(*) INTO v_inativas FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.supplier_id=v_supplier_id AND pv.is_active=false;
  SELECT COUNT(*) INTO v_ativas   FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.supplier_id=v_supplier_id AND pv.is_active=true;
  SELECT COUNT(*) INTO v_stock_neg FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.supplier_id=v_supplier_id AND pv.stock_quantity < 0;
  SELECT COUNT(*) INTO v_sem_sku   FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.supplier_id=v_supplier_id AND (pv.sku IS NULL OR pv.sku='');
  SELECT COUNT(*) INTO v_dup_sku   FROM (SELECT pv.sku FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.supplier_id=v_supplier_id AND pv.is_active=true GROUP BY pv.sku HAVING COUNT(*)>1) d;

  IF v_inativas > v_limite_alerta     THEN v_alert:=true; v_msgs:=array_append(v_msgs,'ALERTA: inativas='||v_inativas||' > limite='||v_limite_alerta); END IF;
  IF v_stock_neg > 0                  THEN v_alert:=true; v_msgs:=array_append(v_msgs,'ALERTA: stock_negativo='||v_stock_neg); END IF;
  IF v_sem_sku > 0                    THEN v_alert:=true; v_msgs:=array_append(v_msgs,'ALERTA: sem_sku='||v_sem_sku); END IF;
  IF v_dup_sku > 0                    THEN v_alert:=true; v_msgs:=array_append(v_msgs,'ALERTA: sku_duplicados='||v_dup_sku); END IF;

  RETURN jsonb_build_object(
    'ok', NOT v_alert, 'checado_em', now(),
    'variants_ativas', v_ativas, 'variants_inativas', v_inativas,
    'baseline_intencional', v_baseline_inativas, 'limite_alerta', v_limite_alerta,
    'stock_negativo', v_stock_neg, 'sem_sku', v_sem_sku, 'sku_duplicados', v_dup_sku,
    'alertas', to_jsonb(v_msgs)
  );
END;
$function$
;

-- fn_asia_populate_image_queue()
-- md5(pg_get_functiondef) em producao: 52bb1d641916f09aaea813416ce942dd
CREATE OR REPLACE FUNCTION public.fn_asia_populate_image_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inseridos INT := 0;
BEGIN
  /*
    Gera CF IDs no padrão: asia-{sku_lower}-{lpad(ordem,2,'0')}
    Exemplo: asia-bac008-01, asia-bac008-02 ...
    Deduplica por url_original (UNIQUE na tabela).
    Pula imagens já em product_images com CF ID válido e source_supplier='ASIA'.
  */
  WITH imagens_brutas AS (
    SELECT DISTINCT ON (img->>'url_origem')
      lower(spr.site_data->>'codigo')                                     AS codigo_pai,
      img->>'url_origem'                                                   AS url_original,
      CASE WHEN img->>'tipo' = 'principal' THEN 'main' ELSE 'gallery' END AS image_type,
      (img->>'ordem')::int                                                 AS ordem,
      p.id                                                                 AS product_id
    FROM public.supplier_products_raw spr
    CROSS JOIN jsonb_array_elements(
      coalesce(spr.site_data->'imagens', '[]'::jsonb)
    ) AS img
    JOIN public.products p
      ON p.sku = spr.site_data->>'codigo'
    JOIN public.produtos_padronizacao pp
      ON pp.product_id = p.id
     AND pp.supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'
    WHERE spr.supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'
      AND spr.site_data IS NOT NULL
      AND (img->>'url_origem') IS NOT NULL
      AND length(img->>'url_origem') > 10
      -- pular imagens já importadas com sucesso
      AND NOT EXISTS (
        SELECT 1 FROM public.product_images pi
        WHERE pi.url_original    = img->>'url_origem'
          AND pi.source_supplier = 'ASIA'
          AND pi.cloudflare_image_id IS NOT NULL
      )
    ORDER BY img->>'url_origem', spr.supplier_sku
  )
  INSERT INTO public.asia_image_import_queue
    (codigo_pai, url_original, cf_image_id_canonical, image_type, display_order, product_id)
  SELECT
    codigo_pai,
    url_original,
    'asia-' || codigo_pai || '-' || lpad(ordem::text, 2, '0') AS cf_image_id_canonical,
    image_type,
    ordem,
    product_id
  FROM imagens_brutas
  ON CONFLICT (url_original) DO NOTHING;

  GET DIAGNOSTICS v_inseridos = ROW_COUNT;

  RETURN jsonb_build_object(
    'inseridos', v_inseridos,
    'ts',        now()
  );
END;
$function$
;

-- fn_audit_category_health()
-- md5(pg_get_functiondef) em producao: 43180527da225dbf16ad8b3b2f06439e
CREATE OR REPLACE FUNCTION public.fn_audit_category_health()
 RETURNS TABLE(categoria_id uuid, categoria_nome text, nivel integer, tipo text, produtos_main integer, produtos_pca integer, descendentes integer, acao_recomendada text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT 
    c.id,
    c.name,
    c.level,
    CASE
      WHEN c.descendants_count > 0 AND COUNT(p.id)=0 AND COUNT(pca.product_id)=0 
        THEN 'navegacao'
      WHEN c.descendants_count = 0 AND COUNT(p.id) = 0 AND COUNT(pca.product_id) > 0 
        THEN 'tag_institucional'
      WHEN c.descendants_count = 0 AND COUNT(p.id) = 0 AND COUNT(pca.product_id) = 0 
        THEN 'vazia'
      ELSE 'ativa'
    END::text as tipo,
    COUNT(DISTINCT p.id)::integer as produtos_main,
    COUNT(DISTINCT pca.product_id)::integer as produtos_pca,
    c.descendants_count::integer,
    CASE
      WHEN c.descendants_count > 0 AND COUNT(p.id)=0 AND COUNT(pca.product_id)=0 
        THEN 'ok — nó de navegação, não requer ação'
      WHEN c.descendants_count = 0 AND COUNT(p.id) = 0 AND COUNT(pca.product_id) > 0 
        THEN 'ok — categoria de tag institucional, manter visível'
      WHEN c.descendants_count = 0 AND COUNT(p.id) = 0 AND COUNT(pca.product_id) = 0 
        THEN 'revisar — categoria vazia: popular com produtos ou ocultar (is_visible=false)'
      ELSE 'ok — categoria ativa com produtos'
    END::text
  FROM categories c
  LEFT JOIN products p ON p.main_category_id = c.id AND p.is_active=true
  LEFT JOIN product_category_assignments pca ON pca.category_id = c.id
  WHERE c.is_active = true
  GROUP BY c.id, c.name, c.level, c.descendants_count
  ORDER BY tipo, c.level, c.name;
$function$
;

-- fn_auto_link_commemorative_dates(uuid)
-- md5(pg_get_functiondef) em producao: a02cdd1772638ff67bdf9dddee535424
CREATE OR REPLACE FUNCTION public.fn_auto_link_commemorative_dates(p_product_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_category_id UUID;
    v_category_name TEXT;
    v_date_record RECORD;
    v_linked_count INTEGER := 0;
BEGIN
    -- 1. Buscar categoria do produto
    SELECT c.id, LOWER(unaccent(c.name))
    INTO v_category_id, v_category_name
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.id = p_product_id;

    IF v_category_id IS NULL THEN
        RETURN 0;
    END IF;

    -- 2. Buscar datas relacionadas à categoria (SEM target_audience='todos' — esse critério era o bug
    --    que linkava todos os 7200 produtos a cada data genérica)
    FOR v_date_record IN (
        SELECT cd.id AS date_id, cd.name AS date_name
        FROM commemorative_dates cd
        WHERE cd.is_active = true
          AND cd.target_audience IS NOT NULL
          AND cd.target_audience <> 'todos'
          AND (
              v_category_name ILIKE '%' || LOWER(cd.target_audience) || '%'
              OR LOWER(cd.target_audience) ILIKE '%' || v_category_name || '%'
          )
    )
    LOOP
        INSERT INTO product_commemorative_dates (
            product_id, commemorative_date_id, relevance_score, source, created_at
        )
        VALUES (
            p_product_id,
            v_date_record.date_id,
            CASE WHEN v_date_record.date_name ILIKE '%' || v_category_name || '%' THEN 10 ELSE 5 END,
            'auto',
            NOW()
        )
        ON CONFLICT (product_id, commemorative_date_id) DO NOTHING;

        IF FOUND THEN v_linked_count := v_linked_count + 1; END IF;
    END LOOP;

    RETURN v_linked_count;

EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Erro vinculando datas do produto %: %', p_product_id, SQLERRM;
    RETURN 0;
END;
$function$
;

-- fn_auto_similarity_groups_v2()
-- md5(pg_get_functiondef) em producao: 77ea7481d5eb2cea122e94d2ad73368e
CREATE OR REPLACE FUNCTION public.fn_auto_similarity_groups_v2()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_groups_created int := 0;
  v_members_added  int := 0;
  v_group_id       uuid;
  v_rec            RECORD;
  v_name           text;
BEGIN
  -- CTE para calcular grupos candidatos (orphans com ≥2 suppliers e ≥3 produtos)
  FOR v_rec IN
    WITH material_map AS (
      SELECT 
        p.id AS product_id,
        p.supplier_id,
        p.supplier_type,
        CASE 
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%alumin%'                        THEN 'ALUMINIO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%plast%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '% pp%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%abs%'                           THEN 'PLASTICO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%inox%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%aço inox%'
            OR (LOWER(COALESCE(p.materials::text,'')) LIKE '%metal%'
              AND LOWER(COALESCE(p.materials::text,'')) NOT LIKE '%alumin%')                THEN 'METAL'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%bambu%'                         THEN 'BAMBU'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%algodão%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%cotton%'                        THEN 'ALGODAO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%tecido%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%oxford%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%nylon%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%poliéster%'                    THEN 'TECIDO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%madeira%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%wood%'                          THEN 'MADEIRA'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%couro%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '% pu %'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%sintético%'                    THEN 'COURO_PU'
          ELSE 'MISTO'
        END AS material_key
      FROM products p
      WHERE p.is_active = true AND p.is_deleted = false
        AND p.supplier_type IS NOT NULL AND p.supplier_type != ''
        AND NOT EXISTS (
          SELECT 1 FROM product_similarity_group_members psgm WHERE psgm.product_id = p.id
        )
    ),
    group_candidates AS (
      SELECT 
        supplier_type,
        material_key,
        COUNT(*) AS n_products,
        COUNT(DISTINCT supplier_id) AS n_suppliers,
        ARRAY_AGG(product_id ORDER BY product_id) AS product_ids
      FROM material_map
      GROUP BY supplier_type, material_key
      HAVING COUNT(*) >= 3 AND COUNT(DISTINCT supplier_id) >= 2
    )
    SELECT * FROM group_candidates ORDER BY n_products DESC
  LOOP
    -- Nome do grupo
    v_name := initcap(regexp_replace(
      COALESCE(v_rec.supplier_type, 'Outros'), '[|/\\&]+', ' | ', 'g'
    )) || ' — ' || v_rec.material_key;

    -- Inserir grupo
    INSERT INTO product_similarity_groups(
      id, name, material_family, capacity_band,
      capacity_min, capacity_max,
      match_criteria, match_source, is_active,
      created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_name, v_rec.material_key, 'ALL',
      0, 99999,
      jsonb_build_object(
        'supplier_type', v_rec.supplier_type,
        'material_key',  v_rec.material_key,
        'min_products',  3,
        'min_suppliers', 2
      ),
      'automatic_v2', true, NOW(), NOW()
    )
    RETURNING id INTO v_group_id;
    v_groups_created := v_groups_created + 1;

    -- Inserir membros
    INSERT INTO product_similarity_group_members(
      id, group_id, product_id, supplier_id,
      is_reference_product, similarity_score,
      match_source, created_at
    )
    SELECT
      gen_random_uuid(), v_group_id, p.id, p.supplier_id,
      false, 1.00, 'automatic_v2', NOW()
    FROM products p
    WHERE p.id = ANY(v_rec.product_ids);

    v_members_added := v_members_added + array_length(v_rec.product_ids, 1);
  END LOOP;

  RETURN jsonb_build_object(
    'groups_created', v_groups_created,
    'members_added',  v_members_added
  );
END;
$function$
;

-- fn_auto_similarity_groups_v3()
-- md5(pg_get_functiondef) em producao: c9822c33b5a1d1835a3945992b33dd0d
CREATE OR REPLACE FUNCTION public.fn_auto_similarity_groups_v3()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ins int:=0; v_mem int:=0;
  v_gid uuid; v_rec RECORD;
BEGIN
  FOR v_rec IN
    WITH mm AS (
      SELECT p.id AS pid, p.supplier_id, p.supplier_type,
        CASE
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%alumin%' THEN 'ALUMINIO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%plast%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '% pp%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%abs%' THEN 'PLASTICO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%inox%'
            OR (LOWER(COALESCE(p.materials::text,'')) LIKE '%metal%'
              AND LOWER(COALESCE(p.materials::text,'')) NOT LIKE '%alumin%') THEN 'METAL'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%bambu%' THEN 'BAMBU'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%algodão%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%cotton%' THEN 'ALGODAO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%tecido%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%oxford%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%nylon%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '%poliéster%' THEN 'TECIDO'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%madeira%' THEN 'MADEIRA'
          WHEN LOWER(COALESCE(p.materials::text,'')) LIKE '%couro%'
            OR LOWER(COALESCE(p.materials::text,'')) LIKE '% pu %' THEN 'COURO_PU'
          ELSE 'MISTO'
        END AS material_key
      FROM products p
      WHERE p.is_active=true AND p.is_deleted=false
        AND p.supplier_type IS NOT NULL AND p.supplier_type!=''
        AND NOT EXISTS (
          SELECT 1 FROM product_similarity_group_members x WHERE x.product_id=p.id
        )
    )
    SELECT supplier_type, material_key,
      COUNT(*) AS n_prod, COUNT(DISTINCT supplier_id) AS n_sup,
      ARRAY_AGG(pid ORDER BY pid) AS pids
    FROM mm
    GROUP BY supplier_type, material_key
    HAVING COUNT(*) >= 3
    ORDER BY COUNT(*) DESC
  LOOP
    INSERT INTO product_similarity_groups(
      id,name,material_family,capacity_band,capacity_min,capacity_max,
      match_criteria,match_source,is_active,created_at,updated_at
    ) VALUES (
      gen_random_uuid(),
      initcap(regexp_replace(COALESCE(v_rec.supplier_type,'Outros'),'[|/\\&]+',' | ','g'))
        || ' — ' || v_rec.material_key || ' (intra)',
      v_rec.material_key,'ALL',0,99999,
      jsonb_build_object('supplier_type',v_rec.supplier_type,'material_key',v_rec.material_key,
        'min_products',3,'min_suppliers',1,'pass','v3_intra'),
      'automatic_v3_intra',true,NOW(),NOW()
    )
    RETURNING id INTO v_gid;
    v_ins:=v_ins+1;

    INSERT INTO product_similarity_group_members(
      id,group_id,product_id,supplier_id,is_reference_product,similarity_score,match_source,created_at
    )
    SELECT gen_random_uuid(),v_gid,p.id,p.supplier_id,false,0.85,'automatic_v3_intra',NOW()
    FROM products p WHERE p.id=ANY(v_rec.pids);

    v_mem:=v_mem+array_length(v_rec.pids,1);
  END LOOP;

  RETURN jsonb_build_object('groups_created',v_ins,'members_added',v_mem);
END;
$function$
;

-- fn_backfill_all_product_tags(integer,boolean,uuid)
-- md5(pg_get_functiondef) em producao: bb5eac4c3c8dc02d0e82588df2032712
CREATE OR REPLACE FUNCTION public.fn_backfill_all_product_tags(p_limit integer DEFAULT 500, p_only_empty boolean DEFAULT false, p_after_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pid       uuid;
  v_last_id   uuid;
  v_processed integer := 0;
  v_added     integer := 0;
  v_errors    integer := 0;
  v_result    jsonb;
BEGIN
  FOR v_pid IN
    SELECT p.id
    FROM products p
    WHERE p.is_active = true
      AND (p_after_id IS NULL OR p.id > p_after_id)
      AND (
        NOT p_only_empty
        OR NOT EXISTS (SELECT 1 FROM product_tags pt WHERE pt.product_id = p.id)
      )
    ORDER BY p.id
    LIMIT p_limit
  LOOP
    BEGIN
      v_result := public.fn_tag_product_complete(v_pid);
      v_added  := v_added + COALESCE((v_result->>'total_added')::int, 0);
    EXCEPTION WHEN OTHERS THEN
      v_errors := v_errors + 1;
    END;
    v_processed := v_processed + 1;
    v_last_id   := v_pid;
  END LOOP;

  RETURN jsonb_build_object(
    'processed', v_processed, 'tags_added', v_added,
    'errors', v_errors, 'last_id', v_last_id
  );
END;
$function$
;

-- fn_backfill_asia_properties()
-- md5(pg_get_functiondef) em producao: 1d0f1cf6a5b41d1aeed4e54059a121ae
CREATE OR REPLACE FUNCTION public.fn_backfill_asia_properties()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total        integer := 0;
  v_ok           integer := 0;
  v_skip         integer := 0;
  v_err          integer := 0;
  r              record;
  v_raw_text     text;
  v_result       jsonb;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (p.id)
      p.id AS product_id,
      p.name AS product_name,
      spr.raw_data->>'descricao' AS descricao,
      spr.raw_data->>'nome'      AS nome_raw
    FROM products p
    JOIN suppliers s ON s.id = p.supplier_id
    JOIN supplier_products_raw spr ON spr.supplier_id = s.id
      AND (spr.supplier_sku = p.supplier_reference
           OR spr.supplier_sku LIKE p.supplier_reference || '-%'
           OR spr.supplier_sku LIKE p.supplier_reference || '|%')
    LEFT JOIN product_properties pp ON pp.product_id = p.id
    WHERE s.code = 'ASIA' AND p.is_active = true AND pp.id IS NULL
      AND spr.status = 'processed'
    ORDER BY p.id, spr.updated_at DESC NULLS LAST
  LOOP
    v_total := v_total + 1;
    v_raw_text := CONCAT_WS(', ', NULLIF(TRIM(r.nome_raw),''), NULLIF(TRIM(r.descricao),''), NULLIF(TRIM(r.product_name),''));
    IF v_raw_text IS NULL OR TRIM(v_raw_text) = '' THEN v_skip := v_skip + 1; CONTINUE; END IF;
    BEGIN
      SELECT public.fn_import_product_properties(r.product_id, v_raw_text, 'backfill_asia', 'asia') INTO v_result;
      IF (v_result->>'properties_imported')::integer > 0 THEN v_ok := v_ok + 1; ELSE v_skip := v_skip + 1; END IF;
    EXCEPTION WHEN OTHERS THEN v_err := v_err + 1;
    END;
  END LOOP;

  -- FASE 2: sem raw_data — usa product.name
  FOR r IN
    SELECT p.id AS product_id, p.name AS product_name
    FROM products p
    JOIN suppliers s ON s.id = p.supplier_id
    LEFT JOIN product_properties pp ON pp.product_id = p.id
    WHERE s.code = 'ASIA' AND p.is_active = true AND pp.id IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM supplier_products_raw spr2
        JOIN suppliers s2 ON s2.id = spr2.supplier_id
        WHERE s2.code = 'ASIA'
          AND (spr2.supplier_sku = p.supplier_reference
               OR spr2.supplier_sku LIKE p.supplier_reference || '-%'
               OR spr2.supplier_sku LIKE p.supplier_reference || '|%')
      )
  LOOP
    v_total := v_total + 1;
    v_raw_text := TRIM(r.product_name);
    IF v_raw_text IS NULL OR v_raw_text = '' THEN v_skip := v_skip + 1; CONTINUE; END IF;
    BEGIN
      SELECT public.fn_import_product_properties(r.product_id, v_raw_text, 'backfill_asia_name', 'asia') INTO v_result;
      IF (v_result->>'properties_imported')::integer > 0 THEN v_ok := v_ok + 1; ELSE v_skip := v_skip + 1; END IF;
    EXCEPTION WHEN OTHERS THEN v_err := v_err + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object('total_processados', v_total, 'com_properties', v_ok, 'sem_match', v_skip, 'erros', v_err,
    'cobertura_pct', ROUND(v_ok::numeric / NULLIF(v_total, 0) * 100, 1));
END;
$function$
;

-- fn_bulk_request_deactivation(uuid[],text,text,text)
-- md5(pg_get_functiondef) em producao: 4ec573195c2ed4e5dee1d79eb1ad9521
CREATE OR REPLACE FUNCTION public.fn_bulk_request_deactivation(p_product_ids uuid[], p_reason text DEFAULT 'Produto sem estoque — fornecedor retirou do catálogo'::text, p_reason_code text DEFAULT 'discontinued'::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid      uuid := auth.uid();
  v_name     text;
  v_created  int := 0;
  v_skipped  int := 0;
  v_pid      uuid;
  v_p        products%ROWTYPE;
  v_req_ids  uuid[] := '{}';
  v_req_id   uuid;
BEGIN
  -- Nome do usuário solicitante
  SELECT COALESCE(raw_user_meta_data->>'full_name', email)
  INTO v_name FROM auth.users WHERE id = v_uid;

  FOREACH v_pid IN ARRAY p_product_ids
  LOOP
    -- Verificar produto
    SELECT * INTO v_p FROM products WHERE id = v_pid;
    IF NOT FOUND OR NOT v_p.is_active THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    -- Pular se já tem solicitação pendente
    IF EXISTS (
      SELECT 1 FROM product_deactivation_requests
      WHERE product_id = v_pid AND status = 'pending'
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO product_deactivation_requests (
      product_id, supplier_id, supplier_reference, product_name,
      reason, reason_code, notes,
      requested_by, requested_by_name, status
    )
    VALUES (
      v_pid, v_p.supplier_id, v_p.supplier_reference, v_p.name,
      p_reason, p_reason_code, p_notes,
      v_uid, COALESCE(v_name,'sistema'), 'pending'
    )
    RETURNING id INTO v_req_id;

    v_req_ids := array_append(v_req_ids, v_req_id);
    v_created := v_created + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'ok',       true,
    'criados',  v_created,
    'pulados',  v_skipped,
    'total',    array_length(p_product_ids, 1),
    'request_ids', to_jsonb(v_req_ids)
  );
END;
$function$
;

-- fn_cascade_deactivate_vss()
-- md5(pg_get_functiondef) em producao: 129be10a8892e1aa2fa23c74a3edaa17
CREATE OR REPLACE FUNCTION public.fn_cascade_deactivate_vss()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Quando variante é desativada, desativar VSS correspondentes
  IF (TG_OP = 'UPDATE') AND (OLD.is_active IS DISTINCT FROM NEW.is_active) AND NOT NEW.is_active THEN
    UPDATE variant_supplier_sources
    SET is_active = FALSE, updated_at = NOW()
    WHERE variant_id = NEW.id AND is_active = TRUE;
  END IF;
  RETURN NEW;
END;
$function$
;

-- fn_check_rowtype_staleness()
-- md5(pg_get_functiondef) em producao: b9875b31f425528b3b2e08f1b07a3e4a
CREATE OR REPLACE FUNCTION public.fn_check_rowtype_staleness()
 RETURNS TABLE(funcao text, tabela_referenciada text, coluna_usada text, status text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH funcoes_com_rowtype AS (
    SELECT p.proname AS fname, p.prosrc AS fsrc
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prolang = (SELECT oid FROM pg_language WHERE lanname = 'plpgsql')
      AND p.prosrc ILIKE '%produtos_padronizacao%ROWTYPE%'
      AND p.proname NOT ILIKE '%check_rowtype%'
  ),
  colunas_silver AS (
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'produtos_padronizacao' AND table_schema = 'public'
      AND column_name IN (
        'diameter_cm','circumference_cm','combined_sizes','supplier_type','supplier_subtype',
        'dimensions_display','box_volume_cm3','is_textil','capacity_ml','box_quantity',
        'box_inner_quantity','ipi_rate','engraving_type','colors','brand',
        'packing_type','repacking_type','capacities','box_image'
      )
  )
  SELECT 
    f.fname,
    'produtos_padronizacao'::text,
    c.column_name,
    CASE WHEN f.fsrc ILIKE ('%s.' || c.column_name || '%')
         THEN '✅ OK — função acessa e compila corretamente'
         ELSE '📋 INFO — coluna não copiada por esta função (normal)'
    END AS status
  FROM funcoes_com_rowtype f
  CROSS JOIN colunas_silver c
  ORDER BY f.fname, status DESC, c.column_name;
$function$
;

-- fn_color_health_full()
-- md5(pg_get_functiondef) em producao: ce4ca2adb33f0db81be6d688de6e1950
CREATE OR REPLACE FUNCTION public.fn_color_health_full()
 RETURNS TABLE(check_id text, categoria text, status text, total bigint, detalhes text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
    v_spot_ok   boolean;
    v_spot_cnt  bigint;
    v_spot_det  text;
BEGIN
    -- C01: Cobertura color_id
    RETURN QUERY
    SELECT 'C01'::text, 'Cobertura color_id Gold'::text,
        CASE WHEN COUNT(*) FILTER (WHERE pv.color_id IS NULL) = 0 THEN '✅ OK' ELSE '❌ ERRO' END::text,
        COUNT(*) FILTER (WHERE pv.color_id IS NOT NULL)::bigint,
        FORMAT('Total ativas: %s | Sem color_id: %s', COUNT(*), COUNT(*) FILTER (WHERE pv.color_id IS NULL))::text
    FROM product_variants pv WHERE pv.is_active = true;

    -- C02: Cobertura color_code
    RETURN QUERY
    SELECT 'C02'::text, 'Cobertura color_code Gold'::text,
        CASE WHEN COUNT(*) FILTER (WHERE pv.color_code IS NULL OR pv.color_code = '') = 0 THEN '✅ OK' ELSE '⚠️ PARCIAL' END::text,
        COUNT(*) FILTER (WHERE pv.color_code IS NOT NULL AND pv.color_code != '')::bigint,
        FORMAT('Total: %s | Sem code: %s | Cobertura: %s%%',
            COUNT(*), COUNT(*) FILTER (WHERE pv.color_code IS NULL OR pv.color_code = ''),
            ROUND(100.0 * COUNT(*) FILTER (WHERE pv.color_code IS NOT NULL AND pv.color_code != '') / NULLIF(COUNT(*),0),1))::text
    FROM product_variants pv WHERE pv.is_active = true;

    -- C03: has_colors consistência
    RETURN QUERY
    SELECT 'C03'::text, 'Consistência has_colors × colors[]'::text,
        CASE WHEN COUNT(*) FILTER (WHERE has_colors = false AND jsonb_array_length(colors) > 1) = 0 THEN '✅ OK' ELSE '⚠️ GAP' END::text,
        COUNT(*) FILTER (WHERE has_colors = false AND jsonb_array_length(colors) > 1)::bigint,
        FORMAT('Multi-cor com has_colors=false: %s', COUNT(*) FILTER (WHERE has_colors = false AND jsonb_array_length(colors) > 1))::text
    FROM products WHERE is_active = true;

    -- C04: Supplier colors sem equivalência
    RETURN QUERY
    SELECT 'C04'::text, 'Supplier colors sem equivalência ativa'::text,
        CASE WHEN COUNT(*) = 0 THEN '✅ OK' ELSE '⚠️ PENDENTE' END::text,
        COUNT(*)::bigint,
        FORMAT('Cores sem mapeamento: %s', COUNT(*))::text
    FROM supplier_colors sc
    LEFT JOIN color_equivalences ce ON ce.supplier_color_id = sc.id AND ce.is_active = true
    WHERE ce.id IS NULL AND sc.is_active = true;

    -- C05: Silver XBZ bicolor
    RETURN QUERY
    SELECT 'C05'::text, 'Silver XBZ bicolor color_id_2'::text,
        CASE WHEN COUNT(*) FILTER (WHERE color_code_2 IS NOT NULL AND color_id_2 IS NULL) = 0 THEN '✅ OK' ELSE '⚠️ GAP' END::text,
        COUNT(*) FILTER (WHERE color_code_2 IS NOT NULL AND color_id_2 IS NOT NULL)::bigint,
        FORMAT('Bicolor: %s | id_2 OK: %s | id_2 NULL: %s',
            COUNT(*) FILTER (WHERE color_code_2 IS NOT NULL),
            COUNT(*) FILTER (WHERE color_code_2 IS NOT NULL AND color_id_2 IS NOT NULL),
            COUNT(*) FILTER (WHERE color_code_2 IS NOT NULL AND color_id_2 IS NULL))::text
    FROM produtos_padronizacao_variantes
    WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900';

    -- C06: Qualidade equivalências
    RETURN QUERY
    SELECT 'C06'::text, 'Qualidade das equivalências'::text,
        CASE WHEN ROUND(100.0 * COUNT(*) FILTER (WHERE match_quality='exact') / NULLIF(COUNT(*),0),0) >= 70 THEN '✅ OK' ELSE '⚠️ BAIXA' END::text,
        COUNT(*) FILTER (WHERE match_quality = 'exact')::bigint,
        FORMAT('Exact: %s | Close: %s | Approx: %s | %%Exact: %s%%',
            COUNT(*) FILTER (WHERE match_quality='exact'),
            COUNT(*) FILTER (WHERE match_quality='close'),
            COUNT(*) FILTER (WHERE match_quality='approximate'),
            ROUND(100.0 * COUNT(*) FILTER (WHERE match_quality='exact') / NULLIF(COUNT(*),0),1))::text
    FROM color_equivalences WHERE is_active = true;

    -- C07: SPOT integrity (usando variável para evitar ambiguidade)
    SELECT
        bool_and(r.status = '✅ OK'),
        COUNT(*) FILTER (WHERE r.status = '✅ OK'),
        STRING_AGG(r.check_name || ':' || r.status, ' | ')
    INTO v_spot_ok, v_spot_cnt, v_spot_det
    FROM fn_spot_color_integrity_check() r;

    RETURN QUERY
    SELECT 'C07'::text, 'Integridade SPOT color_integrity'::text,
        CASE WHEN v_spot_ok THEN '✅ OK' ELSE '❌ FALHAS' END::text,
        v_spot_cnt, v_spot_det;

    -- C08: fn_relatorio_cores_pendentes operacional
    RETURN QUERY
    SELECT 'C08'::text, 'fn_relatorio_cores_pendentes operacional'::text, '✅ OK'::text,
        (SELECT COUNT(*) FROM fn_relatorio_cores_pendentes())::bigint,
        FORMAT('Pendências: %s', (SELECT COUNT(*) FROM fn_relatorio_cores_pendentes()))::text;
END;
$function$
;

-- fn_dequeue_ai_enrichment(integer,text,text)
-- md5(pg_get_functiondef) em producao: b2fbddebc4955da02bfb4227bc904ca2
CREATE OR REPLACE FUNCTION public.fn_dequeue_ai_enrichment(p_batch_size integer DEFAULT 100, p_locked_by text DEFAULT 'n8n'::text, p_enrichment_type text DEFAULT 'all'::text)
 RETURNS TABLE(queue_id uuid, product_id uuid, product_name text, sku text, supplier_ref text, description text, short_desc text, brand text, materials jsonb, dimensions_display text, capacity_ml integer, weight_g integer, allows_person boolean, category_id uuid, category_name text, category_path text, ai_version_current integer, ai_title_exists boolean, ai_description_exists boolean, ai_summary_exists boolean, schema_exists boolean, enrichment_type text, copywriting_config jsonb, raw_data_snapshot jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH dequeued AS (
    UPDATE ai_enrichment_queue q
    SET
      status          = 'processing',
      locked_at       = now(),
      locked_by       = p_locked_by,
      last_attempt_at = now(),
      attempts        = q.attempts + 1,
      updated_at      = now()
    WHERE q.id IN (
      SELECT iq.id FROM ai_enrichment_queue iq
      WHERE iq.status = 'pending'
        AND iq.attempts < iq.max_attempts
        AND (p_enrichment_type = 'all' OR iq.enrichment_type = p_enrichment_type)
      ORDER BY iq.priority ASC, iq.created_at ASC
      LIMIT p_batch_size   -- ✅ CORRIGIDO: respeita exatamente o que o caller passa
      FOR UPDATE SKIP LOCKED
    )
    RETURNING q.id, q.product_id, q.enrichment_type AS q_enrichment_type
  )
  SELECT
    d.id,
    p.id,
    p.name::TEXT,
    p.sku::TEXT,
    p.supplier_reference::TEXT,
    p.description::TEXT,
    p.short_description::TEXT,
    p.brand::TEXT,
    p.materials,
    COALESCE(p.dimensions_display, p.combined_sizes)::TEXT,
    p.capacity_ml,
    p.weight_g,
    COALESCE(p.allows_personalization, false),
    COALESCE(p.main_category_id, p.category_id),
    c.name::TEXT,
    c.full_path_readable::TEXT,
    COALESCE(p.ai_version, 0),
    (p.ai_title IS NOT NULL AND LENGTH(TRIM(COALESCE(p.ai_title,''))) > 0),
    (p.ai_description IS NOT NULL AND LENGTH(TRIM(COALESCE(p.ai_description,''))) > 0),
    (p.ai_summary IS NOT NULL AND LENGTH(TRIM(COALESCE(p.ai_summary,''))) > 0),
    (p.schema_json IS NOT NULL),
    d.q_enrichment_type::TEXT,
    public.get_copywriting_config(COALESCE(p.main_category_id, p.category_id)),
    jsonb_strip_nulls(jsonb_build_object(
      'Area1',                    COALESCE(spr.raw_data->>'Area1',             p.engraving_type),
      'Area2',                    spr.raw_data->>'Area2',
      'CustomizationTypes',       COALESCE(spr.raw_data->>'CustomizationTypes', p.engraving_type),
      'CustomizationDefaultType', spr.raw_data->>'CustomizationDefaultType',
      'DefaultCustomization',     COALESCE(spr.raw_data->>'DefaultCustomization', p.engraving_description),
      'ProductComponents',        spr.raw_data->>'ProductComponents',
      'ProductCertifications',    spr.raw_data->>'ProductCertifications',
      'Certificates',             spr.raw_data->>'Certificates',
      'Materials',                COALESCE(spr.raw_data->>'Materials', p.materials::text),
      'Capacity',                 spr.raw_data->>'Capacity',
      'WeightGr',                 spr.raw_data->>'WeightGr',
      'KeyWords',                 spr.raw_data->>'KeyWords',
      'Properties',               spr.raw_data->>'Properties',
      'Type',                     COALESCE(spr.raw_data->>'Type',          p.supplier_type),
      'SubType',                  COALESCE(spr.raw_data->>'SubType',       p.supplier_subtype),
      'CountryOfOrigin',          COALESCE(spr.raw_data->>'CountryOfOrigin', p.origin_country),
      'Brand',                    COALESCE(spr.raw_data->>'Brand',            p.brand),
      'CombinedSizes',            COALESCE(spr.raw_data->>'CombinedSizes',
                                            p.combined_sizes, p.dimensions_display),
      'EngravingType',            p.engraving_type,
      'SupplierCode',             s.code,
      'SupplierReference',        p.supplier_reference,
      'MinQuantity',              p.min_quantity,
      'PackingType',              p.packing_type,
      'OgImageUrl',               p.og_image_url
    ))
  FROM dequeued d
  JOIN products  p ON p.id = d.product_id
  JOIN suppliers s ON s.id = p.supplier_id
  LEFT JOIN LATERAL (
    SELECT spr2.*
    FROM supplier_products_raw spr2
    WHERE spr2.product_id = p.id AND spr2.raw_data IS NOT NULL
    ORDER BY spr2.updated_at DESC, spr2.id DESC LIMIT 1
  ) spr ON true
  LEFT JOIN categories c ON c.id = COALESCE(p.main_category_id, p.category_id);
END;
$function$
;

-- fn_dryrun_raw_v2(uuid,integer)
-- md5(pg_get_functiondef) em producao: 246bcc451a9ff8af2d9bf9a06ace29fa
CREATE OR REPLACE FUNCTION public.fn_dryrun_raw_v2(p_supplier_id uuid, p_parents integer DEFAULT 3)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pkey_field text;
  v_keys       text[];
  v_before     jsonb;
  v_after      jsonb;
  v_engine     jsonb;
  v_out        jsonb;
BEGIN
  SELECT parent_key_source INTO v_pkey_field FROM supplier_settings WHERE supplier_id=p_supplier_id;
  IF v_pkey_field IS NULL THEN RETURN jsonb_build_object('error','sem parent_key_source'); END IF;

  SELECT array_agg(pkey) INTO v_keys FROM (
     SELECT raw_data->>v_pkey_field AS pkey
       FROM supplier_products_raw
      WHERE supplier_id=p_supplier_id AND NULLIF(raw_data->>v_pkey_field,'') IS NOT NULL
      GROUP BY raw_data->>v_pkey_field HAVING count(*) > 1
      ORDER BY count(*) DESC LIMIT p_parents
  ) t;

  SELECT jsonb_object_agg(ref, jsonb_build_object(
            'name',name,'brand',brand,'origin',origin,'box_w',box_w,'box_q',box_q,
            'pack_class',pack_class,'main_cat',main_cat,'is_active',is_active,
            'n_locked',n_locked,'n_variantes',nv,'amostra',amostra)) INTO v_before
  FROM (
     SELECT p.supplier_reference ref, p.name, p.brand, p.origin_country origin,
            p.box_weight_kg box_w, p.box_quantity box_q, p.packing_classification pack_class,
            p.main_category_id main_cat, p.is_active,
            COALESCE(array_length(p.locked_fields,1),0) n_locked,
            (SELECT count(*) FROM product_variants v WHERE v.product_id=p.id) nv,
            (SELECT jsonb_agg(jsonb_build_object('sku',x.sku,'sup_sku',x.supplier_sku,'cor',x.color_name,'attrs',x.attributes))
               FROM (SELECT sku,supplier_sku,color_name,attributes FROM product_variants
                      WHERE product_id=p.id ORDER BY sku LIMIT 2) x) amostra
       FROM products p WHERE p.supplier_id=p_supplier_id AND p.supplier_reference=ANY(v_keys)
  ) q;

  BEGIN
     UPDATE supplier_products_raw SET status='pending'::supplier_raw_status
      WHERE supplier_id=p_supplier_id AND raw_data->>v_pkey_field = ANY(v_keys);

     v_engine := fn_process_raw_v2(p_supplier_id, p_parents + 10);

     SELECT jsonb_object_agg(ref, jsonb_build_object(
               'name',name,'brand',brand,'origin',origin,'box_w',box_w,'box_q',box_q,
               'pack_class',pack_class,'main_cat',main_cat,'is_active',is_active,
               'n_locked',n_locked,'n_variantes',nv,'amostra',amostra)) INTO v_after
     FROM (
        SELECT p.supplier_reference ref, p.name, p.brand, p.origin_country origin,
               p.box_weight_kg box_w, p.box_quantity box_q, p.packing_classification pack_class,
               p.main_category_id main_cat, p.is_active,
               COALESCE(array_length(p.locked_fields,1),0) n_locked,
               (SELECT count(*) FROM product_variants v WHERE v.product_id=p.id) nv,
               (SELECT jsonb_agg(jsonb_build_object('sku',x.sku,'sup_sku',x.supplier_sku,'cor',x.color_name,'attrs',x.attributes))
                  FROM (SELECT sku,supplier_sku,color_name,attributes FROM product_variants
                         WHERE product_id=p.id ORDER BY sku LIMIT 2) x) amostra
          FROM products p WHERE p.supplier_id=p_supplier_id AND p.supplier_reference=ANY(v_keys)
     ) q;

     v_out := jsonb_build_object('keys',to_jsonb(v_keys),'engine',v_engine,'before',v_before,'after',v_after);
     RAISE EXCEPTION 'DRYRUN_ROLLBACK';
  EXCEPTION WHEN OTHERS THEN
     IF SQLERRM <> 'DRYRUN_ROLLBACK' THEN
        v_out := jsonb_build_object('keys',to_jsonb(v_keys),'erro_motor',SQLERRM,'before',v_before);
     END IF;
  END;
  RETURN v_out;
END $function$
;

-- fn_enrich_commercial_xbz(jsonb)
-- md5(pg_get_functiondef) em producao: 2e395bd1a81bf8bf2e9ad919294987aa
CREATE OR REPLACE FUNCTION public.fn_enrich_commercial_xbz(p_commercial jsonb)
 RETURNS TABLE(vss_atualizadas integer, produtos_rollup integer, sem_match integer, recebidos integer)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_sup uuid; v_upd int:=0; v_roll int:=0; v_nomatch int:=0;
BEGIN
  SELECT id INTO v_sup FROM public.suppliers WHERE code='XBZ' LIMIT 1;
  IF v_sup IS NULL THEN RAISE EXCEPTION 'XBZ nao encontrado'; END IF;

  -- 1) VSS: VendaMinima->min_order_qty, Multiplos->sale_multiplier, IpiTaxa->supplier_ipi_rate
  WITH inp AS (
    SELECT e->>'CodigoXbz' AS cx,
           GREATEST(COALESCE((e->>'VendaMinima')::int,1),1) AS vmin,
           GREATEST(COALESCE((e->>'Multiplos')::int,1),1) AS mult,
           GREATEST(COALESCE((e->>'IpiTaxa')::numeric,0),0) AS ipi
    FROM jsonb_array_elements(p_commercial) e
  ),
  res AS (
    SELECT spr.supplier_sku, i.vmin, i.mult, i.ipi
    FROM inp i
    JOIN public.supplier_products_raw spr ON spr.supplier_id=v_sup AND spr.raw_data->>'CodigoXbz'=i.cx
  ),
  upd AS (
    UPDATE public.variant_supplier_sources vss
       SET min_order_qty=res.vmin, sale_multiplier=res.mult, supplier_ipi_rate=res.ipi, updated_at=now()
    FROM res
    WHERE vss.supplier_id=v_sup AND vss.supplier_sku=res.supplier_sku
      AND (vss.min_order_qty IS DISTINCT FROM res.vmin
        OR vss.sale_multiplier IS DISTINCT FROM res.mult
        OR vss.supplier_ipi_rate IS DISTINCT FROM res.ipi)
    RETURNING vss.id
  )
  SELECT count(*) INTO v_upd FROM upd;

  -- 2) rollup produto-pai (min_order_quantity, ipi_rate) dos afetados
  WITH inp AS (SELECT e->>'CodigoXbz' AS cx FROM jsonb_array_elements(p_commercial) e),
  prod AS (
    SELECT DISTINCT pv.product_id
    FROM inp i
    JOIN public.supplier_products_raw spr ON spr.supplier_id=v_sup AND spr.raw_data->>'CodigoXbz'=i.cx
    JOIN public.variant_supplier_sources vss ON vss.supplier_id=v_sup AND vss.supplier_sku=spr.supplier_sku
    JOIN public.product_variants pv ON pv.id=vss.variant_id
  ),
  agg AS (
    SELECT pr.product_id, MAX(vss.min_order_qty) AS moq, MAX(vss.supplier_ipi_rate) AS ipi
    FROM prod pr
    JOIN public.product_variants pv ON pv.product_id=pr.product_id
    JOIN public.variant_supplier_sources vss ON vss.variant_id=pv.id AND vss.supplier_id=v_sup
    GROUP BY pr.product_id
  ),
  roll AS (
    UPDATE public.products p
       SET min_order_quantity=agg.moq, ipi_rate=agg.ipi, updated_at=now()
    FROM agg WHERE p.id=agg.product_id
      AND (p.min_order_quantity IS DISTINCT FROM agg.moq OR p.ipi_rate IS DISTINCT FROM agg.ipi)
    RETURNING p.id
  )
  SELECT count(*) INTO v_roll FROM roll;

  -- 3) entradas sem correspondencia no bronze (diagnostico)
  SELECT count(*) INTO v_nomatch FROM (
    SELECT e->>'CodigoXbz' cx FROM jsonb_array_elements(p_commercial) e
    EXCEPT SELECT spr.raw_data->>'CodigoXbz' FROM public.supplier_products_raw spr WHERE spr.supplier_id=v_sup
  ) z;

  RETURN QUERY SELECT v_upd, v_roll, v_nomatch, jsonb_array_length(p_commercial);
END; $function$
;

-- fn_enrich_packaging_post_promote(uuid,integer)
-- md5(pg_get_functiondef) em producao: c809388f0f208f56de32cd452df5a800
CREATE OR REPLACE FUNCTION public.fn_enrich_packaging_post_promote(p_supplier_id uuid, p_max_discover integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_extract_cnt int := 0;
  v_compat_cnt  int := 0;
  v_pip_cnt     int := 0;
  v_pip_norm    int := 0;
  v_discover_cnt int := 0;
  v_product RECORD;
  v_disc jsonb;
BEGIN
  PERFORM set_config('app.write_source','pipeline', true);

  -- PASSO 1: Atualizar description_packaging_info e optional_packaging_ref em gold
  WITH upd AS (
    UPDATE products p
    SET description_packaging_info = fn_extract_packaging_info(p.description, p.packing_type),
        optional_packaging_ref = NULLIF((fn_extract_packaging_info(p.description, p.packing_type)->'optional_refs'->>0),''),
        has_optional_packaging = CASE
          WHEN fn_extract_packaging_info(p.description, p.packing_type)->>'has_optional_mention' = 'true'
               OR p.optional_packaging_ref IS NOT NULL THEN true
          ELSE p.has_optional_packaging END
    WHERE p.supplier_id = p_supplier_id
      AND p.description IS NOT NULL
    RETURNING 1
  ) SELECT count(*) INTO v_extract_cnt FROM upd;

  -- PASSO 2: Inserir/atualizar product_packaging_compatibility supplier_indicated
  WITH pares AS (
    SELECT p.id AS product_id, pk.id AS packaging_id, r.ref,
           substring(p.description from '[^.]{0,80}' || r.ref || '[^.]{0,40}') AS trecho
    FROM products p
    CROSS JOIN LATERAL jsonb_array_elements_text(p.description_packaging_info->'optional_refs') r(ref)
    JOIN products pk ON pk.sku = r.ref AND pk.supplier_id = p.supplier_id AND pk.product_type='packaging'
    WHERE p.supplier_id = p_supplier_id AND jsonb_array_length(p.description_packaging_info->'optional_refs') > 0
  )
  INSERT INTO product_packaging_compatibility (
    product_id, packaging_id, compatibility_source, supplier_reference_code,
    supplier_reference_text, is_recommended,
    fit_gap_height_mm, fit_gap_width_mm, fit_gap_length_mm, fit_gap_diameter_mm,
    fit_gap_min_mm, fit_gap_avg_mm, fit_rating
  )
  SELECT pr.product_id, pr.packaging_id, 'supplier_indicated', pr.ref, pr.trecho, true,
         (f->>'gap_height_mm')::numeric, (f->>'gap_width_mm')::numeric,
         (f->>'gap_length_mm')::numeric, (f->>'gap_diameter_mm')::numeric,
         (f->>'gap_min_mm')::numeric, (f->>'gap_avg_mm')::numeric,
         NULLIF(f->>'fit_rating','')
  FROM pares pr
  CROSS JOIN LATERAL (SELECT fn_calculate_packaging_fit(pr.product_id, pr.packaging_id) AS f) c
  ON CONFLICT (product_id, packaging_id) DO UPDATE
     SET compatibility_source='supplier_indicated',
         supplier_reference_code=EXCLUDED.supplier_reference_code,
         supplier_reference_text=EXCLUDED.supplier_reference_text,
         is_recommended=true;
  GET DIAGNOSTICS v_compat_cnt = ROW_COUNT;

  -- PASSO 3: Criar/atualizar product_included_packagings para produtos novos
  WITH candidatos AS (
    SELECT p.id AS product_id,
           COALESCE(NULLIF(trim(p.packing_type),''), initcap(p.description_packaging_info->>'included_mention')) AS nome,
           p.packing_type AS raw_packing,
           p.packing_type_canonical,
           CASE WHEN p.packing_type_canonical ~* 'veludo|aveludad|berco|berço' THEN true ELSE false END AS tem_berco,
           CASE WHEN p.packing_type_canonical ~* 'kraft|craft' THEN 'kraft'
                WHEN p.packing_type_canonical ~* 'veludo|aveludad' THEN 'veludo'
                WHEN p.packing_type_canonical ~* 'non[- ]?woven|tnt' THEN 'non-woven'
                WHEN p.packing_type_canonical ~* 'madeira|bambu' THEN 'madeira'
                WHEN p.packing_type_canonical ~* 'metal|lata|alum' THEN 'metal'
                WHEN p.packing_type_canonical ~* 'pl[aá]stic|pvc' THEN 'plástico'
                WHEN p.packing_type_canonical ~* 'papel seda|manteiga' THEN 'papel seda'
                WHEN p.packing_type_canonical ~* 'caixa|cart[aã]o|estojo' THEN 'cartão'
                WHEN p.packing_type_canonical ~* 'bolsa|saco' THEN 'tecido'
                ELSE NULL END AS material,
           CASE WHEN p.packing_type_canonical ~* 'pret[ao]' THEN 'Preto'
                WHEN p.packing_type_canonical ~* 'branc[ao]' THEN 'Branco'
                WHEN p.packing_type_canonical ~* 'kraft|craft' THEN 'Kraft natural'
                WHEN p.packing_type_canonical ~* 'transparente' THEN 'Transparente' ELSE NULL END AS cor
    FROM products p
    WHERE p.supplier_id = p_supplier_id
      AND p.product_type = 'product'
      AND p.packing_classification = 'commercial'
      AND NOT EXISTS (SELECT 1 FROM product_included_packagings pip WHERE pip.product_id = p.id)
  )
  INSERT INTO product_included_packagings
    (product_id, name, material, color, has_inner_cradle, supplier_packaging_name, is_default, can_be_disabled, can_be_customized, active, notes)
  SELECT product_id, left(nome,200), material, cor, tem_berco, raw_packing, true, true, true, true,
         'Gerado pelo pipeline (fn_enrich_packaging_post_promote)'
  FROM candidatos WHERE nome IS NOT NULL;
  GET DIAGNOSTICS v_pip_cnt = ROW_COUNT;

  -- PASSO 4: Normalizar nomes pip para produtos deste fornecedor
  WITH upd AS (
    UPDATE product_included_packagings pip
    SET name = p.packing_type_canonical
    FROM products p
    WHERE pip.product_id = p.id AND p.supplier_id = p_supplier_id
      AND p.packing_type_canonical IS NOT NULL
      AND pip.name != p.packing_type_canonical AND pip.name = p.packing_type
    RETURNING 1
  ) SELECT count(*) INTO v_pip_norm FROM upd;

  -- PASSO 5: Auto-discover compatibilidade dimensional (limitado a p_max_discover produtos)
  FOR v_product IN
    SELECT id FROM products
    WHERE supplier_id = p_supplier_id AND product_type='product'
      AND is_active = true AND height_cm IS NOT NULL
    ORDER BY updated_at DESC LIMIT p_max_discover
  LOOP
    v_disc := fn_auto_discover_compatible_packagings(v_product.id, 'good');
    v_discover_cnt := v_discover_cnt + COALESCE((v_disc->>'discovered')::int, 0);
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'supplier_id', p_supplier_id,
    'gold_packaging_info_updated', v_extract_cnt,
    'compatibility_supplier_indicated', v_compat_cnt,
    'pip_created', v_pip_cnt,
    'pip_names_normalized', v_pip_norm,
    'compatibility_discovered', v_discover_cnt
  );
END;
$function$
;

-- fn_expire_novelties_with_stats()
-- md5(pg_get_functiondef) em producao: 708341a00eaa15ad079a053daf29b34f
CREATE OR REPLACE FUNCTION public.fn_expire_novelties_with_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
/*
  v2_2026-06-13 — Expira novidades vencidas + sincroniza is_new=false imediatamente.
  FIX vs v1: v1 só desativava product_novelties mas não sincronizava is_new em products.
  Isso causava janela de até ~65min onde o produto ainda mostrava is_new=true
  (até fn_reactivate Frente 4 rodar na hora seguinte).
*/
DECLARE
    v_expired        INTEGER;
    v_before_count   INTEGER;
    v_after_count    INTEGER;
    v_is_new_cleared INTEGER;
BEGIN
    -- Contar antes
    SELECT COUNT(*) INTO v_before_count
    FROM product_novelties WHERE is_active = TRUE;

    -- Expirar novidades onde expires_at já passou
    WITH expired_ids AS (
        UPDATE product_novelties
        SET is_active = FALSE, updated_at = now()
        WHERE is_active = TRUE
          AND expires_at IS NOT NULL
          AND expires_at < NOW()
        RETURNING product_id
    )
    -- Sincronizar is_new=false para produtos cujas novidades expiraram
    -- e que NÃO têm nenhuma outra novelty ativa
    UPDATE products p
    SET is_new              = FALSE,
        novelty_detected_at = NULL,
        novelty_expires_at  = NULL,
        is_new_expires_at   = NULL,
        updated_at          = now()
    WHERE p.id IN (SELECT product_id FROM expired_ids)
      AND p.is_new = TRUE
      AND NOT EXISTS (
          SELECT 1 FROM product_novelties pn
          WHERE pn.product_id = p.id AND pn.is_active = TRUE
      );

    GET DIAGNOSTICS v_is_new_cleared = ROW_COUNT;

    -- Total expirado (separado para não usar CTEs no GET DIAGNOSTICS)
    SELECT COUNT(*) INTO v_expired
    FROM product_novelties
    WHERE is_active = FALSE
      AND updated_at >= now() - interval '10 seconds';

    SELECT COUNT(*) INTO v_after_count
    FROM product_novelties WHERE is_active = TRUE;

    RAISE NOTICE 'fn_expire v2: expiradas=% is_new_cleared=% ativas_antes=% ativas_depois=%',
                 v_expired, v_is_new_cleared, v_before_count, v_after_count;

    RETURN jsonb_build_object(
        'version',         'v2_2026-06-13',
        'expired_count',   v_expired,
        'is_new_cleared',  v_is_new_cleared,
        'active_before',   v_before_count,
        'active_after',    v_after_count,
        'executed_at',     NOW(),
        'next_expiring', (
            SELECT MIN(expires_at)
            FROM product_novelties
            WHERE is_active = TRUE AND expires_at > NOW()
        )
    );
END;
$function$
;

-- fn_extract_item_dims_xbz_from_bronze(integer)
-- md5(pg_get_functiondef) em producao: e56f30e8be3e8d8fdfa5e62e75502314
CREATE OR REPLACE FUNCTION public.fn_extract_item_dims_xbz_from_bronze(p_limit integer DEFAULT 200)
 RETURNS TABLE(component_id uuid, component_name text, sku text, resultado text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rec    RECORD;
  v_raw    RECORD;
  v_raw_id UUID;
  v_alt    NUMERIC; v_lar NUMERIC; v_prof NUMERIC; v_peso NUMERIC;
  v_base   TEXT;
BEGIN
  FOR v_rec IN
    SELECT pkc.id AS comp_id, pkc.component_name,
           pkc.component_sku AS sku,
           REGEXP_REPLACE(pkc.component_sku, '-[A-Z]{2,4}$', '') AS base_sku,
           pkc.kit_product_id
    FROM product_kit_components pkc
    JOIN products p ON p.id = pkc.kit_product_id
    JOIN suppliers s ON s.id = p.supplier_id AND s.code = 'XBZ'
    WHERE pkc.enrichment_status = 'missing'
      AND pkc.is_packaging = FALSE
      AND pkc.component_sku IS NOT NULL
    LIMIT p_limit
  LOOP
    -- Match exato primeiro, depois base SKU
    SELECT raw_data INTO v_raw
    FROM supplier_products_raw
    WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900'
      AND (
        raw_data->>'CodigoAmigavel' = v_rec.sku  OR
        raw_data->>'CodigoAmigavel' = v_rec.base_sku OR
        raw_data->>'CodigoAmigavel' ILIKE v_rec.base_sku || '%'
      )
    ORDER BY CASE WHEN raw_data->>'CodigoAmigavel' = v_rec.sku THEN 0 ELSE 1 END
    LIMIT 1;

    IF NOT FOUND THEN
      component_id := v_rec.comp_id; component_name := v_rec.component_name;
      sku := v_rec.sku; resultado := 'no_match';
      RETURN NEXT; CONTINUE;
    END IF;

    v_alt  := NULLIF((v_raw.raw_data->>'Altura')::NUMERIC, 0);
    v_lar  := NULLIF((v_raw.raw_data->>'Largura')::NUMERIC, 0);
    v_prof := NULLIF((v_raw.raw_data->>'Profundidade')::NUMERIC, 0);
    v_peso := NULLIF((v_raw.raw_data->>'Peso')::NUMERIC, 0);

    IF v_alt IS NULL AND v_lar IS NULL AND v_peso IS NULL THEN
      component_id := v_rec.comp_id; component_name := v_rec.component_name;
      sku := v_rec.sku; resultado := 'zero_dims';
      RETURN NEXT; CONTINUE;
    END IF;

    INSERT INTO kit_component_enrichment_raw (
      kit_product_id, kit_component_id, raw_component_name,
      supplier_component_code, source, source_ref, source_confidence, raw_data
    ) VALUES (
      v_rec.kit_product_id, v_rec.comp_id, v_rec.component_name,
      v_rec.sku, 'supplier_api', v_rec.sku, 0.85,
      jsonb_strip_nulls(jsonb_build_object(
        'component_name',    v_rec.component_name,
        'unit',              'cm',
        'height_mm',         CASE WHEN v_alt  IS NOT NULL THEN ROUND(v_alt  * 10)::INTEGER END,
        'width_mm',          CASE WHEN v_lar  IS NOT NULL THEN ROUND(v_lar  * 10)::INTEGER END,
        'length_mm',         CASE WHEN v_prof IS NOT NULL THEN ROUND(v_prof * 10)::INTEGER END,
        'weight_g',          CASE WHEN v_peso IS NOT NULL THEN ROUND(v_peso)::INTEGER END,
        'is_packaging',      FALSE
      ))
    ) RETURNING id INTO v_raw_id;

    component_id := v_rec.comp_id; component_name := v_rec.component_name; sku := v_rec.sku;
    resultado := 'ok:h' || COALESCE(ROUND(v_alt*10)::TEXT,'?') || 'mm';
    RETURN NEXT;
  END LOOP;
END;
$function$
;

-- fn_extract_kit_dims_from_somarcas_bronze(integer)
-- md5(pg_get_functiondef) em producao: 54470f261ce8fea99a722bc5f4e1811d
CREATE OR REPLACE FUNCTION public.fn_extract_kit_dims_from_somarcas_bronze(p_limit integer DEFAULT 500)
 RETURNS TABLE(component_id uuid, component_name text, dims_raw text, length_mm integer, width_mm integer, height_mm integer, weight_g integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rec   RECORD;
  v_dims  TEXT;
  v_peso  TEXT;
  v_3d    TEXT[]; v_2d TEXT[];
  v_len   NUMERIC; v_wid NUMERIC; v_hgt NUMERIC; v_wgt NUMERIC;
  v_unit  TEXT;
  v_is_pkg BOOLEAN;
  v_rid   UUID; v_pad_id UUID;
BEGIN
  FOR v_rec IN
    SELECT DISTINCT ON (pkc.id)
      pkc.id AS comp_id, pkc.kit_product_id,
      pkc.component_name, pkc.component_type_code, pkc.is_packaging,
      spr.raw_data->>'dimensoes_do_produto' AS dims_raw,
      spr.raw_data->>'peso_da_embalagem'    AS peso_raw
    FROM product_kit_components pkc
    JOIN products p ON p.id = pkc.kit_product_id
    JOIN suppliers s ON s.id = p.supplier_id AND s.name = 'Só Marcas'
    JOIN supplier_products_raw spr ON spr.product_id = p.id AND spr.supplier_id = s.id
    WHERE pkc.enrichment_status = 'missing'
      AND (spr.raw_data->>'dimensoes_do_produto' IS NOT NULL
           OR spr.raw_data->>'peso_da_embalagem' IS NOT NULL)
    ORDER BY pkc.id, spr.updated_at DESC
    LIMIT p_limit
  LOOP
    v_len:=NULL; v_wid:=NULL; v_hgt:=NULL; v_wgt:=NULL;
    v_dims := v_rec.dims_raw;
    v_peso := v_rec.peso_raw;
    v_is_pkg := v_rec.is_packaging;

    IF v_dims IS NOT NULL AND v_dims != '' AND v_dims !~ '^0x0' THEN
      -- Detectar unidade
      v_unit := CASE WHEN v_dims ~* 'mm' THEN 'mm' ELSE 'cm' END;
      -- Normalizar: vírgula → ponto
      v_dims := regexp_replace(v_dims, ',', '.', 'g');
      -- Remover unidades: cm, mm, metros
      v_dims := regexp_replace(v_dims, '(?:mm|cm|m)', '', 'gi');
      -- Tentar 3D
      v_3d := regexp_match(v_dims, '(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)');
      IF v_3d IS NOT NULL THEN
        v_len:=v_3d[1]::NUMERIC; v_wid:=v_3d[2]::NUMERIC; v_hgt:=v_3d[3]::NUMERIC;
        IF v_unit='cm' THEN v_len:=v_len*10; v_wid:=v_wid*10; v_hgt:=v_hgt*10; END IF;
      ELSE
        -- Tentar 2D
        v_2d := regexp_match(v_dims, '(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)');
        IF v_2d IS NOT NULL THEN
          v_len:=v_2d[1]::NUMERIC; v_hgt:=v_2d[2]::NUMERIC;
          IF v_unit='cm' THEN v_len:=v_len*10; v_hgt:=v_hgt*10; END IF;
        END IF;
      END IF;
    END IF;

    -- Peso: "147 g" | "0.250 kg" | "250g"
    IF v_peso IS NOT NULL AND v_peso ~ '\d' THEN
      IF v_peso ~* 'kg' THEN
        v_wgt := (regexp_match(regexp_replace(v_peso,',','.','g'), '(\d+(?:\.\d+)?)(?:\s*kg)'))[1]::NUMERIC * 1000;
      ELSE
        v_wgt := (regexp_match(v_peso, '(\d+(?:[.,]\d+)?)'))[1]::NUMERIC;
        IF v_wgt < 1 THEN v_wgt := v_wgt * 1000; END IF;
      END IF;
    END IF;

    IF COALESCE(v_len,0)>0 OR COALESCE(v_wgt,0)>0 THEN
      BEGIN
        v_rid := fn_extract_dimensions_from_text(
          v_rec.comp_id,
          'somarcas_dimensoes: '||COALESCE(v_rec.dims_raw,'')||' peso:'||COALESCE(v_rec.peso_raw,''),
          jsonb_strip_nulls(jsonb_build_object(
            'unit','mm',
            'length_mm', CASE WHEN COALESCE(v_len,0)>0 THEN v_len::INTEGER END,
            'width_mm',  CASE WHEN COALESCE(v_wid,0)>0 THEN v_wid::INTEGER END,
            'height_mm', CASE WHEN COALESCE(v_hgt,0)>0 THEN v_hgt::INTEGER END,
            'weight_g',  CASE WHEN COALESCE(v_wgt,0)>0 THEN v_wgt::INTEGER END,
            'shape_type','rectangular',
            'is_packaging',v_is_pkg,
            'source_field','dimensoes_do_produto'
          )),
          0.80
        );
        PERFORM fn_standardize_kit_component(v_rid);
        UPDATE kit_component_padronizacao SET padronizacao_status='approved',reviewed_at=NOW()
        WHERE raw_id=v_rid AND padronizacao_status='pending';
        SELECT id INTO v_pad_id FROM kit_component_padronizacao WHERE raw_id=v_rid AND padronizacao_status='approved' LIMIT 1;
        IF v_pad_id IS NOT NULL THEN PERFORM fn_promote_kit_component_padronizacao(v_pad_id); END IF;
        component_id:=v_rec.comp_id; component_name:=v_rec.component_name;
        dims_raw:=v_rec.dims_raw; length_mm:=v_len::INTEGER; width_mm:=v_wid::INTEGER;
        height_mm:=v_hgt::INTEGER; weight_g:=v_wgt::INTEGER; status:='extracted'; RETURN NEXT;
      EXCEPTION WHEN OTHERS THEN
        component_id:=v_rec.comp_id; component_name:=v_rec.component_name;
        dims_raw:=v_rec.dims_raw; length_mm:=NULL; width_mm:=NULL; height_mm:=NULL; weight_g:=NULL;
        status:='error: '||SQLERRM; RETURN NEXT;
      END;
    ELSE
      component_id:=v_rec.comp_id; component_name:=v_rec.component_name;
      dims_raw:=v_rec.dims_raw; length_mm:=NULL; width_mm:=NULL; height_mm:=NULL; weight_g:=NULL;
      status:='no_dims'; RETURN NEXT;
    END IF;
  END LOOP;
END;
$function$
;

-- fn_extract_kit_dims_from_spot_bronze(integer)
-- md5(pg_get_functiondef) em producao: 438431f0da89f21ceb9675b03b80dc40
CREATE OR REPLACE FUNCTION public.fn_extract_kit_dims_from_spot_bronze(p_limit integer DEFAULT 500)
 RETURNS TABLE(component_id uuid, component_name text, component_type text, matched_segment text, length_mm integer, width_mm integer, height_mm integer, diameter_mm integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rec   RECORD;
  v_segs  TEXT[];
  v_seg   TEXT;
  v_match TEXT;
  v_len   NUMERIC; v_wid NUMERIC; v_hgt NUMERIC; v_dia NUMERIC;
  v_3d    TEXT[]; v_2d TEXT[]; v_dia_t TEXT[];
  v_is_pkg BOOLEAN;
  v_rid   UUID; v_pad_id UUID;
BEGIN
  FOR v_rec IN
    SELECT DISTINCT ON (pkc.id)
      pkc.id          AS comp_id,
      pkc.kit_product_id,
      pkc.component_name,
      pkc.component_type_code,
      pkc.is_packaging,
      spr.raw_data->>'CombinedSizes' AS combined
    FROM product_kit_components pkc
    JOIN products p ON p.id = pkc.kit_product_id
    JOIN suppliers s ON s.id = p.supplier_id AND s.name = 'Spot | Stricker'
    JOIN supplier_products_raw spr ON spr.product_id = p.id AND spr.supplier_id = s.id
    WHERE pkc.enrichment_status = 'missing'
      AND spr.raw_data->>'CombinedSizes' IS NOT NULL
      AND spr.raw_data->>'CombinedSizes' != ''
    ORDER BY pkc.id, spr.updated_at DESC
    LIMIT p_limit
  LOOP
    v_match := NULL; v_len := NULL; v_wid := NULL; v_hgt := NULL; v_dia := NULL;
    v_segs  := string_to_array(v_rec.combined, ' | ');
    v_is_pkg := v_rec.component_type_code IN ('CAIXA','NECESSAIRE','ESTOJO_NYLON',
      'ESTOJO_ALUMINIO','ESTOJO_BAMBU','ESTOJO_PU','ESTOJO');

    -- FASE 1: match por label no segmento
    FOREACH v_seg IN ARRAY v_segs LOOP
      IF v_match IS NOT NULL THEN CONTINUE; END IF;
      IF  (v_rec.component_type_code = 'TABUA'        AND v_seg ~* '(?:tábua|tabua)')
       OR (v_rec.component_type_code IN ('FACA','FACA_TRINCHAR') AND v_seg ~* '(?:faca|talher|chaira|pão|queijo|chefe|japonesa|legumes|boning|média|pequena|trinchar)')
       OR (v_rec.component_type_code = 'GARFO'        AND v_seg ~* '(?:garfo|fork)')
       OR (v_rec.component_type_code = 'COLHER'       AND v_seg ~* '(?:colher|spoon|colh)')
       OR (v_rec.component_type_code = 'CHAIRA'       AND v_seg ~* '(?:chaira|steel|afiador)')
       OR (v_rec.component_type_code = 'SACA_ROLHAS'  AND v_seg ~* '(?:saca|rolha|abridor|sommelier)')
       OR (v_rec.component_type_code IN ('CAIXA','NECESSAIRE') AND v_seg ~* '(?:caixa|estojo|box|almofad|presente|kraft|bambu|lata|cortiça|hermét|garrafa|cartão)')
       OR (v_rec.component_type_code = 'ESTOJO_NYLON' AND v_seg ~* '(?:estojo|mala|bolsa|nylon|210d|pouch|algodão|190t|eva|pu)')
       OR (v_rec.component_type_code = 'ESTOJO_ALUMINIO' AND v_seg ~* '(?:estojo|alumin)')
       OR (v_rec.component_type_code = 'CHAVEIRO'     AND v_seg ~* '(?:chaveiro|keychain)')
       OR (v_rec.component_type_code = 'PORTA_CARTAO' AND v_seg ~* '(?:porta.?cart|card)')
       OR (v_rec.component_type_code = 'CANETA'       AND v_seg ~* '(?:esfer|roller|caneta|pen|lápis|lapiseira|ponteira|touch)')
       OR (v_rec.component_type_code = 'CADERNO'      AND v_seg ~* '(?:caderno|notebook|bloco)')
       OR (v_rec.component_type_code = 'ALMOFADA'     AND v_seg ~* '(?:almofada)')
       THEN v_match := v_seg;
      END IF;
    END LOOP;

    -- FASE 2: fallback primeiro segmento sem label
    IF v_match IS NULL AND array_length(v_segs,1) >= 1 THEN
      IF v_segs[1] !~ '^[A-ZÀ-ú][A-Za-zÀ-ú ]+:' AND v_segs[1] ~ '\d+' THEN
        v_match := v_segs[1];
      END IF;
    END IF;

    -- EXTRAIR DIMENSÕES do segmento
    IF v_match IS NOT NULL THEN
      -- ø (cilíndrico)
      v_dia_t := regexp_match(regexp_replace(v_match,',','.','g'),
        'ø\s*(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)');
      IF v_dia_t IS NOT NULL THEN
        v_dia := v_dia_t[1]::NUMERIC; v_hgt := v_dia_t[2]::NUMERIC;
        IF v_dia < 20 THEN v_dia := v_dia*10; END IF;
        IF v_hgt < 20 THEN v_hgt := v_hgt*10; END IF;
      ELSE
        -- 3D
        v_3d := regexp_match(regexp_replace(v_match,',','.','g'),
          '(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)');
        IF v_3d IS NOT NULL THEN
          v_len := v_3d[1]::NUMERIC; v_wid := v_3d[2]::NUMERIC; v_hgt := v_3d[3]::NUMERIC;
          IF v_len<30 AND v_wid<30 AND v_hgt<30 THEN v_len:=v_len*10; v_wid:=v_wid*10; v_hgt:=v_hgt*10; END IF;
        ELSE
          -- 2D
          v_2d := regexp_match(regexp_replace(v_match,',','.','g'),
            '(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)');
          IF v_2d IS NOT NULL THEN
            v_len := v_2d[1]::NUMERIC; v_hgt := v_2d[2]::NUMERIC;
            IF v_len<30 AND v_hgt<30 THEN v_len:=v_len*10; v_hgt:=v_hgt*10; END IF;
          END IF;
        END IF;
      END IF;
    END IF;

    -- COMITAR se tem pelo menos 1 dimensão
    IF COALESCE(v_len,0)>0 OR COALESCE(v_dia,0)>0 THEN
      BEGIN
        v_rid := fn_extract_dimensions_from_text(
          v_rec.comp_id,
          'spot_combined_sizes: '||COALESCE(v_rec.combined,''),
          jsonb_strip_nulls(jsonb_build_object(
            'unit','mm',
            'length_mm',   CASE WHEN COALESCE(v_len,0)>0 THEN v_len::INTEGER END,
            'width_mm',    CASE WHEN COALESCE(v_wid,0)>0 THEN v_wid::INTEGER END,
            'height_mm',   CASE WHEN COALESCE(v_hgt,0)>0 THEN v_hgt::INTEGER END,
            'diameter_mm', CASE WHEN COALESCE(v_dia,0)>0 THEN v_dia::INTEGER END,
            'shape_type',  CASE WHEN COALESCE(v_dia,0)>0 THEN 'cylindrical' ELSE 'rectangular' END,
            'is_packaging', v_is_pkg,
            'source_field','CombinedSizes'
          )),
          0.85
        );
        PERFORM fn_standardize_kit_component(v_rid);
        UPDATE kit_component_padronizacao SET padronizacao_status='approved',reviewed_at=NOW()
        WHERE raw_id=v_rid AND padronizacao_status='pending';
        SELECT id INTO v_pad_id FROM kit_component_padronizacao WHERE raw_id=v_rid AND padronizacao_status='approved' LIMIT 1;
        IF v_pad_id IS NOT NULL THEN PERFORM fn_promote_kit_component_padronizacao(v_pad_id); END IF;
        component_id:=v_rec.comp_id; component_name:=v_rec.component_name; component_type:=v_rec.component_type_code;
        matched_segment:=v_match; length_mm:=v_len::INTEGER; width_mm:=v_wid::INTEGER;
        height_mm:=v_hgt::INTEGER; diameter_mm:=v_dia::INTEGER; status:='extracted'; RETURN NEXT;
      EXCEPTION WHEN OTHERS THEN
        component_id:=v_rec.comp_id; component_name:=v_rec.component_name; component_type:=v_rec.component_type_code;
        matched_segment:=v_match; length_mm:=NULL; width_mm:=NULL; height_mm:=NULL; diameter_mm:=NULL;
        status:='error: '||SQLERRM; RETURN NEXT;
      END;
    ELSE
      component_id:=v_rec.comp_id; component_name:=v_rec.component_name; component_type:=v_rec.component_type_code;
      matched_segment:=v_match; length_mm:=NULL; width_mm:=NULL; height_mm:=NULL; diameter_mm:=NULL;
      status:='no_dims'; RETURN NEXT;
    END IF;
  END LOOP;
END;
$function$
;

-- fn_extract_kit_dims_from_xbz_bronze(integer)
-- md5(pg_get_functiondef) em producao: b3cc73465811e42218aca719937e46f8
CREATE OR REPLACE FUNCTION public.fn_extract_kit_dims_from_xbz_bronze(p_limit integer DEFAULT 300)
 RETURNS TABLE(component_id uuid, component_name text, length_mm integer, width_mm integer, height_mm integer, weight_g integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_rec RECORD; v_rid UUID; v_pad_id UUID;
BEGIN
  FOR v_rec IN
    SELECT DISTINCT ON (pkc.id)
      pkc.id AS comp_id, pkc.kit_product_id, pkc.component_name, pkc.component_type_code, pkc.is_packaging,
      (spr.raw_data->>'Profundidade')::NUMERIC AS len,
      (spr.raw_data->>'Largura')::NUMERIC      AS wid,
      (spr.raw_data->>'Altura')::NUMERIC       AS hgt,
      (spr.raw_data->>'Peso')::NUMERIC         AS wgt
    FROM product_kit_components pkc
    JOIN products p ON p.id = pkc.kit_product_id
    JOIN suppliers s ON s.id = p.supplier_id AND s.code = 'XBZ'
    JOIN supplier_products_raw spr ON spr.product_id = p.id AND spr.supplier_id = s.id
    WHERE pkc.enrichment_status = 'missing'
      AND (
        (spr.raw_data->>'Profundidade')::NUMERIC > 0 OR
        (spr.raw_data->>'Largura')::NUMERIC > 0 OR
        (spr.raw_data->>'Altura')::NUMERIC > 0
      )
    ORDER BY pkc.id, spr.updated_at DESC
    LIMIT p_limit
  LOOP
    IF COALESCE(v_rec.len,0)>0 OR COALESCE(v_rec.wid,0)>0 OR COALESCE(v_rec.hgt,0)>0 THEN
      BEGIN
        v_rid := fn_extract_dimensions_from_text(
          v_rec.comp_id,
          'xbz_bronze: Profundidade='||v_rec.len||' Largura='||v_rec.wid||' Altura='||v_rec.hgt||' Peso='||v_rec.wgt,
          jsonb_strip_nulls(jsonb_build_object(
            'unit','mm',
            'length_mm',  CASE WHEN COALESCE(v_rec.len,0)>0 THEN v_rec.len::INTEGER END,
            'width_mm',   CASE WHEN COALESCE(v_rec.wid,0)>0 THEN v_rec.wid::INTEGER END,
            'height_mm',  CASE WHEN COALESCE(v_rec.hgt,0)>0 THEN v_rec.hgt::INTEGER END,
            'weight_g',   CASE WHEN COALESCE(v_rec.wgt,0)>0 THEN v_rec.wgt::INTEGER END,
            'is_packaging', v_rec.is_packaging,
            'shape_type', 'rectangular',
            'source_field','xbz_bronze'
          )), 0.80
        );
        PERFORM fn_standardize_kit_component(v_rid);
        UPDATE kit_component_padronizacao SET padronizacao_status='approved',reviewed_at=NOW()
        WHERE raw_id=v_rid AND padronizacao_status='pending';
        SELECT id INTO v_pad_id FROM kit_component_padronizacao WHERE raw_id=v_rid AND padronizacao_status='approved' LIMIT 1;
        IF v_pad_id IS NOT NULL THEN PERFORM fn_promote_kit_component_padronizacao(v_pad_id); END IF;
        component_id:=v_rec.comp_id; component_name:=v_rec.component_name;
        length_mm:=v_rec.len::INTEGER; width_mm:=v_rec.wid::INTEGER;
        height_mm:=v_rec.hgt::INTEGER; weight_g:=v_rec.wgt::INTEGER;
        status:='extracted'; RETURN NEXT;
      EXCEPTION WHEN OTHERS THEN
        component_id:=v_rec.comp_id; component_name:=v_rec.component_name;
        length_mm:=NULL; width_mm:=NULL; height_mm:=NULL; weight_g:=NULL;
        status:='error: '||SQLERRM; RETURN NEXT;
      END;
    END IF;
  END LOOP;
END;
$function$
;

-- fn_extract_pkg_dims_from_bronze(integer)
-- md5(pg_get_functiondef) em producao: 89032c9505fe154d79e1ffb88fb72a47
CREATE OR REPLACE FUNCTION public.fn_extract_pkg_dims_from_bronze(p_limit integer DEFAULT 500)
 RETURNS TABLE(component_id uuid, component_name text, kit_ref text, raw_id uuid, resultado text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rec  RECORD;
  v_raw  RECORD;
  v_dims JSONB;
  v_raw_id UUID;
  v_pad_id UUID;
  v_ext_l  INTEGER; v_ext_w INTEGER; v_ext_h INTEGER;
  v_unit   TEXT;
BEGIN
  FOR v_rec IN
    SELECT
      pkc.id            AS comp_id,
      pkc.component_name,
      pkc.kit_product_id,
      p.supplier_reference AS kit_ref,
      p.supplier_id,
      s.code            AS supplier_code
    FROM product_kit_components pkc
    JOIN products p ON p.id = pkc.kit_product_id
    JOIN suppliers s ON s.id = p.supplier_id
    WHERE pkc.enrichment_status = 'missing'
      AND pkc.is_packaging = TRUE
      AND s.code IN ('STRICKER','SOMARCAS','ASIA','XBZ')
    LIMIT p_limit
  LOOP
    -- Buscar o raw_data do KIT no bronze
    SELECT raw_data INTO v_raw
    FROM supplier_products_raw spr
    WHERE spr.supplier_id = v_rec.supplier_id
      AND (
        spr.raw_data->>'ProdReference'  = v_rec.kit_ref OR  -- SPOT
        spr.raw_data->>'CodigoAmigavel' = v_rec.kit_ref OR  -- XBZ
        spr.raw_data->>'referencia'     = REPLACE(v_rec.kit_ref, 'ASIA-','') OR -- ASIA
        spr.raw_data->>'codigo'         = v_rec.kit_ref     -- SOMARCAS
      )
    LIMIT 1;

    IF NOT FOUND THEN
      component_id   := v_rec.comp_id;
      component_name := v_rec.component_name;
      kit_ref        := v_rec.kit_ref;
      raw_id         := NULL;
      resultado      := 'no_bronze_match';
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- Extrair dimensões por fornecedor
    v_dims := NULL;
    v_ext_l := NULL; v_ext_w := NULL; v_ext_h := NULL;

    IF v_rec.supplier_code = 'STRICKER' THEN
      -- Box em MM direto
      v_ext_l := NULLIF(ROUND((v_raw.raw_data->>'BoxLengthMM')::NUMERIC * 1000), 0)::INTEGER; -- está em metros!
      v_ext_w := NULLIF(ROUND((v_raw.raw_data->>'BoxWidthMM')::NUMERIC * 1000), 0)::INTEGER;
      v_ext_h := NULLIF(ROUND((v_raw.raw_data->>'BoxHeightMM')::NUMERIC * 1000), 0)::INTEGER;
      v_unit := 'mm_from_spot_bronze';

    ELSIF v_rec.supplier_code IN ('SOMARCAS','ASIA') THEN
      -- Parsear texto "142x142x95 mm (AxLxP)" ou "235x230x93 mm (AxLxP)"
      DECLARE
        v_text TEXT := v_raw.raw_data->>'dimensoes_da_embalagem';
        v_match TEXT[];
      BEGIN
        v_match := REGEXP_MATCH(v_text,
          '(\d+)\s*[xX×]\s*(\d+)\s*[xX×]\s*(\d+)\s*(mm|cm)',
          'i'
        );
        IF v_match IS NOT NULL THEN
          v_unit := v_match[4];
          IF LOWER(v_unit) = 'cm' THEN
            v_ext_l := ROUND(v_match[1]::NUMERIC * 10)::INTEGER;
            v_ext_w := ROUND(v_match[2]::NUMERIC * 10)::INTEGER;
            v_ext_h := ROUND(v_match[3]::NUMERIC * 10)::INTEGER;
          ELSE
            v_ext_l := v_match[1]::INTEGER;
            v_ext_w := v_match[2]::INTEGER;
            v_ext_h := v_match[3]::INTEGER;
          END IF;
          v_unit := 'mm_from_bronze_text';
        END IF;
      END;

    ELSIF v_rec.supplier_code = 'XBZ' THEN
      -- XBZ: Altura/Largura/Profundidade em CM
      v_ext_l := NULLIF(ROUND((v_raw.raw_data->>'Profundidade')::NUMERIC * 10), 0)::INTEGER;
      v_ext_w := NULLIF(ROUND((v_raw.raw_data->>'Largura')::NUMERIC * 10), 0)::INTEGER;
      v_ext_h := NULLIF(ROUND((v_raw.raw_data->>'Altura')::NUMERIC * 10), 0)::INTEGER;
      v_unit := 'mm_from_xbz_bronze_cm';
    END IF;

    IF v_ext_l IS NULL AND v_ext_w IS NULL AND v_ext_h IS NULL THEN
      component_id := v_rec.comp_id; component_name := v_rec.component_name;
      kit_ref := v_rec.kit_ref; raw_id := NULL; resultado := 'no_dims_in_raw';
      RETURN NEXT;
      CONTINUE;
    END IF;

    v_dims := jsonb_build_object(
      'component_name',   v_rec.component_name,
      'is_packaging',     TRUE,
      'unit',             'mm',
      'pkg_ext_length_mm', v_ext_l,
      'pkg_ext_width_mm',  v_ext_w,
      'pkg_ext_height_mm', v_ext_h,
      'source_note',      v_unit,
      'kit_ref',          v_rec.kit_ref
    );

    INSERT INTO kit_component_enrichment_raw (
      kit_product_id, kit_component_id,
      raw_component_name, source, source_ref, source_confidence, raw_data
    ) VALUES (
      v_rec.kit_product_id, v_rec.comp_id,
      v_rec.component_name,
      'supplier_api', v_rec.kit_ref, 0.75,
      v_dims
    ) RETURNING id INTO v_raw_id;

    component_id   := v_rec.comp_id;
    component_name := v_rec.component_name;
    kit_ref        := v_rec.kit_ref;
    raw_id         := v_raw_id;
    resultado      := 'inserted:' || COALESCE(v_ext_l::TEXT,'?') || 'x' || COALESCE(v_ext_w::TEXT,'?') || 'x' || COALESCE(v_ext_h::TEXT,'?') || 'mm';
    RETURN NEXT;
  END LOOP;
END;
$function$
;

-- fn_find_compatible_packagings(uuid,integer)
-- md5(pg_get_functiondef) em producao: b70e5f4940b683f24ecfc2d67ca1076f
CREATE OR REPLACE FUNCTION public.fn_find_compatible_packagings(p_product_id uuid, p_limit integer DEFAULT 10)
 RETURNS TABLE(packaging_id uuid, sku character varying, name character varying, price numeric, fit_rating character varying, gap_min_mm numeric, same_supplier boolean, recommended boolean)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT pkg.id, pkg.sku::VARCHAR, pkg.name::VARCHAR, pkg.sale_price,  -- CORRIGIDO: base_price → sale_price
         ppc.fit_rating::VARCHAR, ppc.fit_gap_min_mm, ppc.is_same_supplier, ppc.is_recommended
  FROM product_packaging_compatibility ppc
  JOIN products pkg ON pkg.id = ppc.packaging_id AND pkg.is_active = TRUE
  WHERE ppc.product_id = p_product_id AND ppc.active = TRUE
    AND ppc.fit_rating IN ('tight', 'good', 'loose')
  ORDER BY ppc.is_recommended DESC, ppc.is_same_supplier DESC,
           CASE ppc.fit_rating WHEN 'tight' THEN 1 WHEN 'good' THEN 2 ELSE 3 END,
           pkg.sale_price ASC NULLS LAST  -- CORRIGIDO: base_price → sale_price
  LIMIT p_limit;
END;
$function$
;

-- fn_finish_import_batch(uuid)
-- md5(pg_get_functiondef) em producao: cf338d0ac70b1e249e878bc33adf6303
CREATE OR REPLACE FUNCTION public.fn_finish_import_batch(p_batch_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_products_total INT;
    v_products_processed INT;
    v_products_errors INT;
    v_variants_total INT;
    v_variants_processed INT;
    v_variants_errors INT;
BEGIN
    SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'processed'::supplier_raw_status), COUNT(*) FILTER (WHERE process_errors IS NOT NULL)
    INTO v_products_total, v_products_processed, v_products_errors
    FROM supplier_products_raw WHERE import_batch_id = p_batch_id;
    
    SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'processed'::supplier_raw_status), COUNT(*) FILTER (WHERE process_errors IS NOT NULL)
    INTO v_variants_total, v_variants_processed, v_variants_errors
    FROM supplier_variants_raw WHERE import_batch_id = p_batch_id;
    
    UPDATE supplier_import_batches SET 
        status = CASE WHEN v_products_errors > 0 OR v_variants_errors > 0 THEN 'completed_with_errors' ELSE 'completed' END,
        finished_at = NOW(),
        products_imported = v_products_processed - v_products_errors,
        products_errors = v_products_errors,
        variants_imported = v_variants_processed - v_variants_errors,
        variants_errors = v_variants_errors
    WHERE id = p_batch_id;
    
    RETURN jsonb_build_object(
        'success', true,
        'batch_id', p_batch_id,
        'products', jsonb_build_object('total', v_products_total, 'processed', v_products_processed, 'errors', v_products_errors),
        'variants', jsonb_build_object('total', v_variants_total, 'processed', v_variants_processed, 'errors', v_variants_errors)
    );
END;
$function$
;

-- fn_get_asia_product_dims_for_kit(uuid)
-- md5(pg_get_functiondef) em producao: 08993bc0630aef3100d117911674317a
CREATE OR REPLACE FUNCTION public.fn_get_asia_product_dims_for_kit(p_kit_product_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'altura',      (spr.raw_data->'atributos'->>'altura'),
    'largura',     (spr.raw_data->'atributos'->>'largura'),
    'comprimento', (spr.raw_data->'atributos'->>'comprimento'),
    'peso',        (spr.raw_data->'atributos'->>'peso_produto'),
    'ref',         spr.supplier_reference
  )
  FROM supplier_products_raw spr
  JOIN suppliers s ON s.id = spr.supplier_id AND s.code = 'ASIA'
  WHERE spr.product_id = p_kit_product_id
    AND spr.raw_data->'atributos' IS NOT NULL
  LIMIT 1;
$function$
;

-- fn_get_color_swatches_batch(uuid[])
-- md5(pg_get_functiondef) em producao: 54987ff03a1e5c5e2f0451f11143b411
CREATE OR REPLACE FUNCTION public.fn_get_color_swatches_batch(p_product_ids uuid[])
 RETURNS TABLE(product_id uuid, color_swatches jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    p.id                              AS product_id,
    fn_rebuild_color_swatches(p.id)  AS color_swatches
  FROM products p
  WHERE p.id = ANY(p_product_ids)
    AND p.has_colors = true
    AND p.is_active  = true
    AND (p.is_deleted = false OR p.is_deleted IS NULL);
$function$
;

-- fn_get_discontinued_products(text,text,text,integer,integer)
-- md5(pg_get_functiondef) em producao: cb9b42edd118278c99983924fcc240ed
CREATE OR REPLACE FUNCTION public.fn_get_discontinued_products(p_supplier_code text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_status text DEFAULT 'stock_zero'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rows    jsonb;
  v_total   int;
  v_limit   int  := GREATEST(0, LEAST(COALESCE(p_limit, 50), 500));
  v_offset  int  := GREATEST(0, COALESCE(p_offset, 0));
  v_status  text := COALESCE(p_status, 'stock_zero');
  v_suppliers uuid[] := ARRAY[
    'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid,
    'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid,
    'd2734e23-d633-4819-bb15-e51aa44e2118'::uuid,
    '841cd690-210a-422a-908c-7676828db272'::uuid
  ];
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM products p JOIN suppliers s ON s.id = p.supplier_id
  WHERE p.supplier_id = ANY(v_suppliers)
    AND p.is_active = true
    AND (v_status = 'has_request' OR p.stock_quantity = 0)
    AND (p_supplier_code IS NULL OR s.code = p_supplier_code)
    AND (p_search IS NULL OR
         p.name ILIKE '%' || p_search || '%' OR
         p.supplier_reference ILIKE '%' || p_search || '%')
    AND (v_status NOT IN ('has_request') OR EXISTS (
      SELECT 1 FROM product_deactivation_requests pdr
      WHERE pdr.product_id = p.id AND pdr.status = 'pending'
    ));

  SELECT jsonb_agg(row)
  INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'id',                 p.id,
      'supplier_code',      s.code,
      'supplier_name',      s.name,
      'supplier_reference', p.supplier_reference,
      'name',               p.name,
      'sku',                p.sku,
      'stock_quantity',     p.stock_quantity,
      'is_stockout',        p.is_stockout,
      'is_active',          p.is_active,
      'sale_price',         p.sale_price,
      'cost_price',         p.cost_price,
      'primary_image_url',  p.primary_image_url,
      'last_sync_at',       p.last_sync_at,
      'updated_at',         p.updated_at,
      'stock_zero_since',   p.updated_at,
      'deactivation_request', (
        SELECT jsonb_build_object(
          'id',           pdr.id,
          'status',       pdr.status,
          'reason',       pdr.reason,
          'reason_code',  pdr.reason_code,
          'requested_by', pdr.requested_by_name,
          'requested_at', pdr.requested_at,
          'approved_by',  pdr.approved_by_name,
          'approved_at',  pdr.approved_at
        )
        FROM product_deactivation_requests pdr
        WHERE pdr.product_id = p.id ORDER BY pdr.requested_at DESC LIMIT 1
      ),
      'variants_ativas',     (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=true),
      'variants_com_estoque',(SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=true AND pv.stock_quantity>0)
    ) AS row
    FROM products p JOIN suppliers s ON s.id = p.supplier_id
    WHERE p.supplier_id = ANY(v_suppliers)
      AND p.is_active = true
      AND (v_status = 'has_request' OR p.stock_quantity = 0)
      AND (p_supplier_code IS NULL OR s.code = p_supplier_code)
      AND (p_search IS NULL OR
           p.name ILIKE '%' || p_search || '%' OR
           p.supplier_reference ILIKE '%' || p_search || '%')
      AND (v_status NOT IN ('has_request') OR EXISTS (
        SELECT 1 FROM product_deactivation_requests pdr
        WHERE pdr.product_id = p.id AND pdr.status = 'pending'
      ))
    ORDER BY p.updated_at DESC, p.id   -- ← TIE-BREAKER ADICIONADO
    LIMIT v_limit OFFSET v_offset
  ) sub;

  RETURN jsonb_build_object(
    'total',   v_total,
    'limit',   v_limit,
    'offset',  v_offset,
    'items',   COALESCE(v_rows, '[]')
  );
END;
$function$
;

-- fn_get_discontinued_stats()
-- md5(pg_get_functiondef) em producao: 41a9f82e2130b452c067d33602e23bd8
CREATE OR REPLACE FUNCTION public.fn_get_discontinued_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_por_forn jsonb;
  v_totals   jsonb;
BEGIN
  -- Stats por fornecedor
  SELECT jsonb_agg(row ORDER BY row->>'supplier_code')
  INTO v_por_forn
  FROM (
    SELECT jsonb_build_object(
      'supplier_code',  s.code,
      'supplier_name',  s.name,
      'supplier_id',    p.supplier_id::text,
      'total_ativos',   COUNT(*) FILTER (WHERE p.is_active = true),
      'stock_zero',     COUNT(*) FILTER (WHERE p.stock_quantity = 0 AND p.is_active = true),
      'inativos',       COUNT(*) FILTER (WHERE p.is_active = false),
      'pendentes',      COUNT(*) FILTER (WHERE EXISTS (
                          SELECT 1 FROM product_deactivation_requests pdr
                          WHERE pdr.product_id=p.id AND pdr.status='pending'
                        ))
    ) AS row
    FROM products p
    JOIN suppliers s ON s.id = p.supplier_id
    WHERE p.supplier_id IN (
      'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0',
      'd6718a29-e954-4c1b-bd84-03ea24884900',
      'd2734e23-d633-4819-bb15-e51aa44e2118',
      '841cd690-210a-422a-908c-7676828db272'
    )
    GROUP BY s.code, s.name, p.supplier_id
  ) sub;

  -- Totais globais
  SELECT jsonb_build_object(
    'total_stock_zero',     SUM(CASE WHEN p.stock_quantity = 0 AND p.is_active = true  THEN 1 ELSE 0 END),
    'total_inativos',       SUM(CASE WHEN p.is_active = false THEN 1 ELSE 0 END),
    'total_ativos',         SUM(CASE WHEN p.is_active = true  THEN 1 ELSE 0 END),
    'pendentes_aprovacao',  (SELECT COUNT(*) FROM product_deactivation_requests WHERE status='pending')
  ) INTO v_totals
  FROM products p
  WHERE p.supplier_id IN (
    'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0',
    'd6718a29-e954-4c1b-bd84-03ea24884900',
    'd2734e23-d633-4819-bb15-e51aa44e2118',
    '841cd690-210a-422a-908c-7676828db272'
  );

  RETURN v_totals || jsonb_build_object('por_fornecedor', COALESCE(v_por_forn, '[]'));
END;
$function$
;

-- fn_get_reposicao_variants_summary(uuid[])
-- md5(pg_get_functiondef) em producao: aea21092406370cf4e15e9fe00a9c1ab
CREATE OR REPLACE FUNCTION public.fn_get_reposicao_variants_summary(p_product_ids uuid[])
 RETURNS TABLE(product_id uuid, variants_summary jsonb, total_variants integer, variants_in_stock integer, variants_zeroed integer, variants_with_upcoming integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH v_today AS (
    SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d
  ),
  future_dates AS (
    SELECT pv.id AS variant_id, x.d::date AS dt
    FROM public.product_variants pv
    CROSS JOIN LATERAL (VALUES
      (pv.next_date_1),(pv.next_date_2),(pv.next_date_3),
      (pv.next_date_4),(pv.next_date_5),(pv.next_date_6)
    ) AS x(d)
    WHERE pv.product_id = ANY(p_product_ids)
      AND x.d IS NOT NULL
      AND x.d::date > (SELECT v_today.d FROM v_today)
    UNION ALL
    SELECT vss.variant_id, x.d::date
    FROM public.variant_supplier_sources vss
    JOIN public.product_variants pv2 ON pv2.id = vss.variant_id
    CROSS JOIN LATERAL (VALUES
      (vss.next_date_1),(vss.next_date_2),(vss.next_date_3),
      (vss.next_date_4),(vss.next_date_5),(vss.next_date_6)
    ) AS x(d)
    WHERE pv2.product_id = ANY(p_product_ids)
      AND COALESCE(vss.is_active, true) = true
      AND x.d IS NOT NULL
      AND x.d::date > (SELECT v_today.d FROM v_today)
  ),
  next_per_variant AS (
    SELECT variant_id, MIN(dt) AS next_restock_date
    FROM future_dates
    GROUP BY variant_id
  ),
  vs AS (
    SELECT
      pv.product_id,
      pv.id                                   AS variant_id,
      pv.color_name                           AS nome,
      pv.color_hex                            AS hex,
      COALESCE(pv.stock_quantity, 0)::int     AS stock_qty,
      npv.next_restock_date
    FROM public.product_variants pv
    LEFT JOIN next_per_variant npv ON npv.variant_id = pv.id
    WHERE pv.product_id = ANY(p_product_ids)
      AND COALESCE(pv.is_active, true) = true
  )
  SELECT
    vs.product_id,
    jsonb_agg(
      jsonb_build_object(
        'variant_id',           vs.variant_id,
        'nome',                 vs.nome,
        'hex',                  vs.hex,
        'stock_qty',            vs.stock_qty,
        'has_upcoming_restock', (vs.next_restock_date IS NOT NULL),
        'next_restock_date',    vs.next_restock_date
      )
      ORDER BY vs.nome NULLS LAST
    )                                                              AS variants_summary,
    COUNT(*)::int                                                  AS total_variants,
    COUNT(*) FILTER (WHERE vs.stock_qty > 0)::int                  AS variants_in_stock,
    COUNT(*) FILTER (WHERE vs.stock_qty = 0
                     AND vs.next_restock_date IS NULL)::int        AS variants_zeroed,
    COUNT(*) FILTER (WHERE vs.next_restock_date IS NOT NULL)::int  AS variants_with_upcoming
  FROM vs
  GROUP BY vs.product_id;
$function$
;

-- fn_get_spot_feb2026_ids(integer,integer)
-- md5(pg_get_functiondef) em producao: bda30e7fe73c5499cea581447f2c042d
CREATE OR REPLACE FUNCTION public.fn_get_spot_feb2026_ids(p_offset integer DEFAULT 0, p_limit integer DEFAULT 500)
 RETURNS TABLE(cloudflare_image_id text, filename text, image_type text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT pi.cloudflare_image_id, pi.filename, pi.image_type
  FROM product_images pi
  JOIN products p ON p.id=pi.product_id
  JOIN suppliers s ON s.id=p.supplier_id
  WHERE s.code='STRICKER'
    AND pi.created_at::date IN ('2026-02-04','2026-02-06')
  ORDER BY pi.cloudflare_image_id
  LIMIT p_limit OFFSET p_offset;
$function$
;

-- fn_ingest_asia_hg_batch(jsonb)
-- md5(pg_get_functiondef) em producao: 1ed0c419f07782de8a52dd6c8f0a0b75
CREATE OR REPLACE FUNCTION public.fn_ingest_asia_hg_batch(p_produtos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id     uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_atualizados     int  := 0;
  v_nao_encontrados int  := 0;
  v_erros           int  := 0;
  v_row_count       int;
  v_produto         jsonb;
  v_sku             text;
  v_f3_patch        jsonb;
  v_hash_novo       text;
  v_sqf             int;
  v_sp              boolean;
  v_asp             boolean;
BEGIN
  FOR v_produto IN SELECT * FROM jsonb_array_elements(p_produtos)
  LOOP
    BEGIN
      v_sku := trim(v_produto->>'sku');
      IF v_sku IS NULL OR v_sku = '' THEN CONTINUE; END IF;

      v_sqf := NULLIF(NULLIF(trim(COALESCE(v_produto->>'stock_quantity_future','')), ''), 'null')::numeric::int;
      v_sp  := CASE WHEN (v_produto->>'susceptible_product') IN ('true','false')
                    THEN (v_produto->>'susceptible_product')::boolean
                    ELSE NULL END;
      v_asp := CASE WHEN (v_produto->>'active_stock_sp') IN ('true','false')
                    THEN (v_produto->>'active_stock_sp')::boolean
                    ELSE NULL END;

      v_f3_patch := jsonb_build_object(
        '_f3_fonte',              'hg_products_publico',
        '_f3_updated_at',         to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SSZ'),
        'hg_id',                  v_produto->>'id',
        'susceptible_product',    v_sp,
        'active_stock_sp',        v_asp,
        'stock_quantity_future',  v_sqf,
        'characteristics_image',  COALESCE(v_produto->'characteristics_images'->'featured_image', 'null'::jsonb),
        'video_embed_urls', COALESCE(
          (SELECT jsonb_agg(emb)
           FROM jsonb_array_elements(COALESCE(v_produto->'video_product','[]'::jsonb)) vp,
                jsonb_array_elements(COALESCE(vp->'embedUrl','[]'::jsonb)) emb),
          '[]'::jsonb
        ),
        'tags_styled',    COALESCE(v_produto->'tags',       '[]'::jsonb),
        'variations_hg',  COALESCE(v_produto->'variations', '[]'::jsonb)
      );

      v_hash_novo := md5(v_f3_patch::text);

      WITH rows_to_update AS (
        SELECT id, site_data->>'_f3_hash' as hash_atual
        FROM supplier_products_raw
        WHERE supplier_id = v_supplier_id
          AND (
            supplier_sku = v_sku
            OR supplier_sku = v_sku || 'P'
            OR supplier_sku LIKE v_sku || '-%'
            OR raw_data->>'referencia' = v_sku
            OR (raw_data->>'referencia' IS NOT NULL
                AND raw_data->>'referencia' != ''
                AND v_sku LIKE (raw_data->>'referencia') || '%')
          )
      )
      UPDATE supplier_products_raw spr SET
        site_data  = COALESCE(site_data, '{}'::jsonb)
                     || v_f3_patch
                     || jsonb_build_object('_f3_hash', v_hash_novo),
        updated_at = now()
      FROM rows_to_update rtu
      WHERE spr.id = rtu.id
        AND (rtu.hash_atual IS DISTINCT FROM v_hash_novo);

      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_atualizados := v_atualizados + v_row_count;

      IF NOT EXISTS (
        SELECT 1 FROM supplier_products_raw
        WHERE supplier_id = v_supplier_id
          AND (
            supplier_sku = v_sku
            OR supplier_sku = v_sku || 'P'
            OR supplier_sku LIKE v_sku || '-%'
            OR raw_data->>'referencia' = v_sku
            OR (raw_data->>'referencia' IS NOT NULL
                AND raw_data->>'referencia' != ''
                AND v_sku LIKE (raw_data->>'referencia') || '%')
          )
      ) THEN
        v_nao_encontrados := v_nao_encontrados + 1;
      END IF;

    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'atualizados',     v_atualizados,
    'nao_encontrados', v_nao_encontrados,
    'erros',           v_erros,
    'total_input',     jsonb_array_length(p_produtos)
  );
END;
$function$
;

-- fn_ingest_asia_hg_debug_sample(jsonb,integer)
-- md5(pg_get_functiondef) em producao: 7666f03575d8e9a7f0df02699a75404d
CREATE OR REPLACE FUNCTION public.fn_ingest_asia_hg_debug_sample(p_produtos jsonb, p_max_erros integer DEFAULT 5)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_produto     jsonb;
  v_sku         text;
  v_erros       jsonb := '[]'::jsonb;
  v_sqf         int;
  v_patch       jsonb;
  v_ok          int := 0;
BEGIN
  FOR v_produto IN SELECT * FROM jsonb_array_elements(p_produtos)
  LOOP
    BEGIN
      v_sku := trim(v_produto->>'sku');
      IF v_sku IS NULL OR v_sku = '' THEN CONTINUE; END IF;
      
      v_sqf := NULLIF(NULLIF(trim(COALESCE(v_produto->>'stock_quantity_future','')), ''), 'null')::int;

      v_patch := jsonb_build_object(
        '_f3_fonte',              'hg_products_publico',
        '_f3_updated_at',         to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SSZ'),
        'hg_id',                  v_produto->>'id',
        'susceptible_product',    CASE WHEN (v_produto->>'susceptible_product') IN ('true','false') THEN (v_produto->>'susceptible_product')::boolean ELSE NULL END,
        'active_stock_sp',        CASE WHEN (v_produto->>'active_stock_sp') IN ('true','false') THEN (v_produto->>'active_stock_sp')::boolean ELSE NULL END,
        'stock_quantity_future',  v_sqf,
        'characteristics_image',  COALESCE(v_produto->'characteristics_images'->'featured_image', 'null'::jsonb),
        'video_embed_urls', COALESCE(
          (SELECT jsonb_agg(emb)
           FROM jsonb_array_elements(COALESCE(v_produto->'video_product','[]'::jsonb)) vp,
                jsonb_array_elements(COALESCE(vp->'embedUrl','[]'::jsonb)) emb),
          '[]'::jsonb
        ),
        'tags_styled',    COALESCE(v_produto->'tags',       '[]'::jsonb),
        'variations_hg',  COALESCE(v_produto->'variations', '[]'::jsonb)
      );
      
      -- Tenta o UPDATE sem capturar erro
      UPDATE supplier_products_raw SET
        site_data  = COALESCE(site_data, '{}'::jsonb) || v_patch,
        updated_at = now()
      WHERE supplier_id = v_supplier_id
        AND (
          supplier_sku = v_sku OR supplier_sku = v_sku || 'P'
          OR supplier_sku LIKE v_sku || '-%'
          OR raw_data->>'referencia' = v_sku
          OR (raw_data->>'referencia' IS NOT NULL AND raw_data->>'referencia' != ''
              AND v_sku LIKE (raw_data->>'referencia') || '%')
        );
      v_ok := v_ok + 1;

    EXCEPTION WHEN OTHERS THEN
      IF jsonb_array_length(v_erros) < p_max_erros THEN
        v_erros := v_erros || jsonb_build_object(
          'sku', v_sku,
          'erro', SQLERRM,
          'estado', SQLSTATE,
          'sqf_raw', v_produto->>'stock_quantity_future',
          'sp_raw', v_produto->>'susceptible_product'
        );
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object('ok', v_ok, 'erros', v_erros);
END;
$function$
;

-- fn_link_asia_colors_from_bronze()
-- md5(pg_get_functiondef) em producao: b46ba9bb059b4f8ce93475e2f5c76d58
CREATE OR REPLACE FUNCTION public.fn_link_asia_colors_from_bronze()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id     uuid   := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_updated_bronze  int    := 0;
  v_updated_name    int    := 0;
  v_total_before    int;
  v_total_after     int;
BEGIN
  SELECT COUNT(*) INTO v_total_before
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id
  WHERE p.supplier_id = v_supplier_id AND pv.color_id IS NULL AND pv.is_active = true;

  -- ESTRATÉGIA 1: Cor via Bronze (atributos.cor.value)
  WITH bronze_resolved AS (
    SELECT DISTINCT ON (pv.id)
      pv.id AS variant_id,
      vm.color_variation_id,
      vm.internal_color_name,
      vm.internal_hex
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
    JOIN supplier_products_raw spr
      ON spr.supplier_id = p.supplier_id
      AND spr.supplier_sku = RTRIM(p.supplier_reference, 'P')
    JOIN supplier_colors sc
      ON sc.supplier_id = v_supplier_id AND sc.is_active = true
      AND LOWER(TRIM(sc.name)) = LOWER(TRIM(spr.raw_data->'atributos'->'cor'->>'value'))
    JOIN vw_color_mapping vm ON vm.supplier_color_id = sc.id AND vm.rank = 1
    WHERE p.supplier_id = v_supplier_id AND pv.color_id IS NULL AND pv.is_active = true
      AND spr.raw_data->'atributos'->'cor'->>'value' IS NOT NULL
    ORDER BY pv.id, vm.confidence_score DESC
  )
  UPDATE product_variants pv
  SET color_id = br.color_variation_id, color_name = br.internal_color_name,
      color_hex = br.internal_hex, updated_at = now()
  FROM bronze_resolved br WHERE pv.id = br.variant_id AND pv.color_id IS NULL;
  GET DIAGNOSTICS v_updated_bronze = ROW_COUNT;

  -- ESTRATÉGIA 2: Cor via nome no Bronze (palavras-chave no campo 'nome')
  WITH kw_map(keyword, cv_id, cv_name, cv_hex) AS (
    VALUES
      ('PRETO',       'aaa46113-20f7-4585-83ab-1ec49cc40fc2'::uuid, 'Preto', '#000000'),
      ('PRETA',       'aaa46113-20f7-4585-83ab-1ec49cc40fc2'::uuid, 'Preto', '#000000'),
      ('BRANCO',      '77ec212c-47f8-4a6f-ba66-1734c286d67b'::uuid, 'Branco', '#FFFFFF'),
      ('BRANCA',      '77ec212c-47f8-4a6f-ba66-1734c286d67b'::uuid, 'Branco', '#FFFFFF'),
      ('AZUL',        '34b1361e-f965-4aea-b801-2001246c7d1e'::uuid, 'Azul', '#0000FF'),
      ('VERDE',       'a366339c-b41d-4c3d-80cb-d8baabdf8f32'::uuid, 'Verde Floresta', '#228B22'),
      ('VERMELHO',    'c98f9e38-a2e7-48a2-8260-a8f11c744670'::uuid, 'Vermelho Escarlate', '#FF2400'),
      ('AMARELO',     '7598ef45-35be-4c56-8569-8eeaf3d0bd99'::uuid, 'Amarelo Milho', '#FBEC5D'),
      ('ROSA',        '81ab1f0f-6db5-4b5d-9364-a1b8b0c2ad84'::uuid, 'Rosa Bebê', '#F4C2C2'),
      ('CINZA',       'beb6fa6a-eca8-4b9e-b861-b4a12c2c0020'::uuid, 'Cinza', '#808080'),
      ('GRAFITE',     'cb83a06e-25b0-4060-9668-e7835e141af3'::uuid, 'Cinza Grafite', '#2F2F2F'),
      ('DOURADO',     'a276ea9b-73ad-44e4-b6e3-14ee820ba89d'::uuid, 'Dourado Brilhante', '#FFD700'),
      ('PRATA',       'b4feaacd-2442-4597-bf55-c9c36ea61756'::uuid, 'Prata', '#C0C0C0'),
      ('MARROM',      'ba704fdf-2bec-4d03-b02e-37a36417bf99'::uuid, 'Marrom Conhaque', '#795548'),
      ('NATURAL',     '0ee9d87f-9a1f-4d8f-b54a-a66ea06bab86'::uuid, 'Natural', '#BB8B64'),
      ('BAMBU',       '73c0af09-efb9-4fea-9cdb-cbaff0ee2626'::uuid, 'Bambu', '#D4B87A'),
      ('MADEIRA',     'fb0f72cb-e35d-45bb-9766-19fac825253b'::uuid, 'Madeira', '#8B5E3C'),
      ('TRANSPARENTE','779c443f-0367-4b67-8774-687f7673cfb4'::uuid, 'Transparente', '#d8d8d8'),
      ('LARANJA',     'ae8d181a-1bea-4a75-8fa1-26abb4078420'::uuid, 'Laranja', '#FF9800'),
      ('ROXO',        '56dd484f-b17f-47d2-a8ae-f6612069227d'::uuid, 'Roxo Púrpura', '#800080'),
      ('VINHO',       '1a88e747-d496-4614-96e2-19f800c0f922'::uuid, 'Vermelho Bordô', '#800020')
  ),
  name_resolved AS (
    SELECT DISTINCT ON (pv.id) pv.id AS variant_id, km.cv_id, km.cv_name, km.cv_hex
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
    JOIN supplier_products_raw spr
      ON spr.supplier_id = p.supplier_id
      AND spr.supplier_sku = RTRIM(p.supplier_reference, 'P')
    JOIN kw_map km ON spr.raw_data->>'nome' ILIKE '%' || km.keyword || '%'
    WHERE p.supplier_id = v_supplier_id AND pv.color_id IS NULL AND pv.is_active = true
    ORDER BY pv.id
  )
  UPDATE product_variants pv
  SET color_id = nr.cv_id, color_name = nr.cv_name, color_hex = nr.cv_hex, updated_at = now()
  FROM name_resolved nr WHERE pv.id = nr.variant_id AND pv.color_id IS NULL;
  GET DIAGNOSTICS v_updated_name = ROW_COUNT;

  SELECT COUNT(*) INTO v_total_after
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id
  WHERE p.supplier_id = v_supplier_id AND pv.color_id IS NULL AND pv.is_active = true;

  RETURN jsonb_build_object(
    'status','ok','supplier','ASIA',
    'antes', v_total_before, 'depois', v_total_after,
    'resolvidos_bronze', v_updated_bronze,
    'resolvidos_nome', v_updated_name,
    'restam_sem_cor', v_total_after
  );
END;
$function$
;

-- fn_link_cf_image(uuid,text,text,uuid,boolean)
-- md5(pg_get_functiondef) em producao: 2c6c204e246dc2499743cb86cfb088f8
CREATE OR REPLACE FUNCTION public.fn_link_cf_image(p_img_id uuid, p_cf_id text, p_url_cdn text, p_product_id uuid DEFAULT NULL::uuid, p_is_primary boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Atualizar product_images (mantém URL CF bruta)
  UPDATE product_images
  SET
    cloudflare_image_id = p_cf_id,
    url_cdn             = p_url_cdn,
    updated_at          = now()
  WHERE id = p_img_id;

  -- Se for imagem principal, atualizar products.primary_image_url
  -- FIX 2026-06-09: usa url_cdn CF direto (remove conversão proxy Workers.dev)
  IF p_is_primary AND p_product_id IS NOT NULL THEN
    UPDATE products
    SET
      primary_image_url = p_url_cdn,
      updated_at        = now()
    WHERE id = p_product_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'img_id', p_img_id, 'cf_id', p_cf_id);

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'error', SQLERRM, 'img_id', p_img_id);
END;
$function$
;

-- fn_link_sm_colors_from_title()
-- md5(pg_get_functiondef) em producao: 9275a71526cdc38e1fd03ea7a43d26f3
CREATE OR REPLACE FUNCTION public.fn_link_sm_colors_from_title()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id uuid := '841cd690-210a-422a-908c-7676828db272';
  v_updated     int  := 0;
  v_total_before int;
  v_total_after  int;
BEGIN
  SELECT COUNT(*) INTO v_total_before
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id
  WHERE p.supplier_id = v_supplier_id AND pv.color_id IS NULL AND pv.is_active = true;

  -- Mapeamento semântico por título do Bronze
  -- Regras em ordem de prioridade (DISTINCT ON preserva a 1ª)
  WITH titulo_map(pattern, cv_id, cv_name, cv_hex, prioridade) AS (
    VALUES
      -- Materiais específicos (maior prioridade)
      ('%BAMBU%',           '73c0af09-efb9-4fea-9cdb-cbaff0ee2626'::uuid, 'Bambu',           '#D4B87A', 1),
      ('%MADEIRA%',         'fb0f72cb-e35d-45bb-9766-19fac825253b'::uuid, 'Madeira',          '#8B5E3C', 1),
      ('%INOX%',            'b0342859-437c-439b-a4bf-d323a2b6681e'::uuid, 'Prata Inox',       '#B4BDC7', 2),
      ('%KRAFT%',           '27eeaf94-4493-4f0e-9878-50100df4ef56'::uuid, 'Kraft',             '#C4A36D', 2),
      ('%VIDRO%',           '779c443f-0367-4b67-8774-687f7673cfb4'::uuid, 'Transparente',     '#d8d8d8', 2),
      ('%CRISTAL%',         '779c443f-0367-4b67-8774-687f7673cfb4'::uuid, 'Transparente',     '#d8d8d8', 2),
      ('%TRANSPARENTE%',    '779c443f-0367-4b67-8774-687f7673cfb4'::uuid, 'Transparente',     '#d8d8d8', 2),
      -- Cores diretas no título
      ('% PRETO%',          'aaa46113-20f7-4585-83ab-1ec49cc40fc2'::uuid, 'Preto',            '#000000', 3),
      ('% PRETA%',          'aaa46113-20f7-4585-83ab-1ec49cc40fc2'::uuid, 'Preto',            '#000000', 3),
      ('PRETO %',           'aaa46113-20f7-4585-83ab-1ec49cc40fc2'::uuid, 'Preto',            '#000000', 3),
      ('PRETA %',           'aaa46113-20f7-4585-83ab-1ec49cc40fc2'::uuid, 'Preto',            '#000000', 3),
      ('% BRANCO%',         '77ec212c-47f8-4a6f-ba66-1734c286d67b'::uuid, 'Branco',           '#FFFFFF', 3),
      ('% BRANCA%',         '77ec212c-47f8-4a6f-ba66-1734c286d67b'::uuid, 'Branco',           '#FFFFFF', 3),
      ('% AZUL%',           '34b1361e-f965-4aea-b801-2001246c7d1e'::uuid, 'Azul',             '#2196F3', 3),
      ('% VERDE%',          'a366339c-b41d-4c3d-80cb-d8baabdf8f32'::uuid, 'Verde Floresta',   '#228B22', 3),
      ('% VERMELHO%',       'c98f9e38-a2e7-48a2-8260-a8f11c744670'::uuid, 'Vermelho Escarlate','#FF2400', 3),
      ('% AMARELO%',        '7598ef45-35be-4c56-8569-8eeaf3d0bd99'::uuid, 'Amarelo Milho',    '#FBEC5D', 3),
      ('% ROSA%',           '81ab1f0f-6db5-4b5d-9364-a1b8b0c2ad84'::uuid, 'Rosa Bebê',       '#F4C2C2', 3),
      ('% CINZA%',          'beb6fa6a-eca8-4b9e-b861-b4a12c2c0020'::uuid, 'Cinza',            '#9E9E9E', 3),
      ('% DOURADO%',        'a276ea9b-73ad-44e4-b6e3-14ee820ba89d'::uuid, 'Dourado Brilhante','#FFD700', 3),
      ('% DOURADA%',        'a276ea9b-73ad-44e4-b6e3-14ee820ba89d'::uuid, 'Dourado Brilhante','#FFD700', 3),
      ('% NATURAL%',        '0ee9d87f-9a1f-4d8f-b54a-a66ea06bab86'::uuid, 'Natural',          '#BB8B64', 3),
      -- KITs e produtos multi-componente → Colorido (menor prioridade, fallback)
      ('%KIT%',             '2006d7eb-9d4d-4d96-9e0d-fed83c8a5b59'::uuid, 'Colorido',         '#ababab', 10),
      ('%JOGO%',            '2006d7eb-9d4d-4d96-9e0d-fed83c8a5b59'::uuid, 'Colorido',         '#ababab', 10),
      ('%CONJUNTO%',        '2006d7eb-9d4d-4d96-9e0d-fed83c8a5b59'::uuid, 'Colorido',         '#ababab', 10),
      -- Fallback universal
      ('%',                 '2006d7eb-9d4d-4d96-9e0d-fed83c8a5b59'::uuid, 'Colorido',         '#ababab', 99)
  ),
  resolved AS (
    SELECT DISTINCT ON (pv.id)
      pv.id AS variant_id,
      tm.cv_id, tm.cv_name, tm.cv_hex
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
    JOIN supplier_products_raw spr
      ON spr.supplier_id = p.supplier_id AND spr.supplier_sku = p.supplier_reference
    JOIN titulo_map tm ON spr.raw_data->>'titulo' ILIKE tm.pattern
    WHERE p.supplier_id = v_supplier_id
      AND pv.color_id IS NULL AND pv.is_active = true
    ORDER BY pv.id, tm.prioridade ASC
  )
  UPDATE product_variants pv
  SET
    color_id   = r.cv_id,
    color_name = r.cv_name,
    color_hex  = r.cv_hex,
    updated_at = now()
  FROM resolved r WHERE pv.id = r.variant_id AND pv.color_id IS NULL;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  SELECT COUNT(*) INTO v_total_after
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id
  WHERE p.supplier_id = v_supplier_id AND pv.color_id IS NULL AND pv.is_active = true;

  RETURN jsonb_build_object(
    'status','ok','supplier','SOMARCAS',
    'antes', v_total_before, 'depois', v_total_after,
    'resolvidos', v_updated,
    'restam_sem_cor', v_total_after
  );
END;
$function$
;

-- fn_populate_novelties_from_supplier()
-- md5(pg_get_functiondef) em producao: f5b10fc13068a6cec3ec7413d8f811e7
CREATE OR REPLACE FUNCTION public.fn_populate_novelties_from_supplier()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
/*
  v4.1_2026-06-13 — Backfill de novidades para produtos recentemente promovidos.
  FIX v4.1: INSERT agora inclui supplier_id e supplier_code (antes omitidos → registros NULL)
*/
DECLARE
    v_inserted        INTEGER := 0;
    v_expired         INTEGER := 0;
    v_skipped         INTEGER := 0;
    rec               RECORD;
    v_update_date     TIMESTAMPTZ;
    v_expires_at      TIMESTAMPTZ;
    v_is_active       BOOLEAN;
    v_source          TEXT;
    v_lock_acquired   BOOLEAN;
    LOCK_ID CONSTANT  BIGINT := 73910284;
BEGIN
    SELECT pg_try_advisory_xact_lock(LOCK_ID) INTO v_lock_acquired;
    IF NOT v_lock_acquired THEN
        RETURN jsonb_build_object(
            'version','v4.1_2026-06-13',
            'status','skipped_already_running',
            'executed_at', now()
        );
    END IF;

    FOR rec IN
        SELECT DISTINCT ON (p.id)
            p.id            AS product_id,
            p.supplier_id   AS supplier_id,   -- FIX v4.1: adicionado
            p.created_at    AS product_created_at,
            s.code          AS supplier_code,
            spr.raw_data->>'UpdateDate' AS update_date_str
        FROM products p
        JOIN suppliers s ON s.id = p.supplier_id
        LEFT JOIN supplier_products_raw spr ON spr.product_id = p.id
        WHERE p.is_active    = true
          AND p.is_stockout  = false
          AND p.supplier_id != 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'  -- exclui SPOT
          AND p.created_at  >= now() - INTERVAL '30 days'
          AND NOT EXISTS (
              SELECT 1 FROM product_novelties pn WHERE pn.product_id = p.id
          )
        ORDER BY p.id, spr.created_at DESC
    LOOP
        v_source := lower(coalesce(rec.supplier_code,'generic')) || '_recently_promoted';

        BEGIN
            IF rec.update_date_str IS NOT NULL AND rec.update_date_str != '' THEN
                v_update_date := TO_TIMESTAMP(rec.update_date_str, 'MM/DD/YYYY HH24:MI:SS');
            ELSE
                v_update_date := rec.product_created_at;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            v_update_date := rec.product_created_at;
        END;

        v_expires_at := v_update_date + INTERVAL '30 days';
        v_is_active  := v_expires_at > NOW();

        BEGIN
            -- FIX v4.1: supplier_id e supplier_code agora incluídos
            INSERT INTO product_novelties (
                product_id, supplier_id, supplier_code,
                detected_at, expires_at, is_active, source, notes
            ) VALUES (
                rec.product_id,
                rec.supplier_id,       -- FIX v4.1
                rec.supplier_code,     -- FIX v4.1
                v_update_date,
                v_expires_at,
                v_is_active,
                v_source,
                'Backfill v4.1: supplier_id incluído, fonte dinâmica por fornecedor'
            );

            IF v_is_active THEN
                UPDATE products
                SET is_new_expires_at = v_expires_at, updated_at = now()
                WHERE id = rec.product_id AND is_new = true AND is_new_expires_at IS NULL;
                v_inserted := v_inserted + 1;
            ELSE
                v_expired := v_expired + 1;
            END IF;
        EXCEPTION WHEN unique_violation THEN
            v_skipped := v_skipped + 1;
        END;
    END LOOP;

    RETURN jsonb_build_object(
        'version',            'v4.1_2026-06-13',
        'total_processed',    v_inserted + v_expired,
        'active_novelties',   v_inserted,
        'already_expired',    v_expired,
        'skipped_duplicates', v_skipped,
        'fix',                'supplier_id_e_supplier_code_agora_incluidos',
        'executed_at',        now()
    );
END;
$function$
;

-- fn_process_asia_stock_pending(integer)
-- md5(pg_get_functiondef) em producao: a23928e7a37952f935d9a3161822ccc0
CREATE OR REPLACE FUNCTION public.fn_process_asia_stock_pending(p_limit integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_ASIA uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  r RECORD;
  v_stock int;
  v_nd1 date; v_nq1 int;
  v_nd2 date; v_nq2 int;
  v_nd3 date; v_nq3 int;
  v_up int;
  v_seen int:=0; v_applied int:=0; v_missing int:=0;
  v_t0 timestamptz:=clock_timestamp();
  v_prev_data jsonb;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior';
  END IF;
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_process_asia_stock_pending')::bigint) THEN
    RETURN jsonb_build_object('success',true,'skipped','lock_ocupado');
  END IF;
  PERFORM set_config('app.write_source','pipeline_stock',true);

  FOR r IN
    SELECT id, supplier_reference, stock_data, raw_data
    FROM public.supplier_products_raw
    WHERE supplier_id=v_ASIA AND stock_status='pending'
    ORDER BY stock_synced_at NULLS FIRST, id
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  LOOP
    v_seen := v_seen + 1;
    v_stock := public.fn_safe_int(COALESCE(r.stock_data->>'qtd_estoque',r.raw_data->>'var_estoque'));
    v_prev_data := COALESCE(r.stock_data->'previsao_entrega',r.raw_data->'previsao_entrega','[]'::jsonb);

    -- Janela 1: com guard > CURRENT_DATE (Silver também não recebe passadas)
    v_nd1 := CASE
      WHEN COALESCE(v_prev_data->0->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
       AND LEFT(v_prev_data->0->>'data',10)::date > CURRENT_DATE
      THEN LEFT(v_prev_data->0->>'data',10)::date
      ELSE NULL END;
    v_nq1 := CASE WHEN v_nd1 IS NOT NULL THEN public.fn_safe_int(v_prev_data->0->>'quantidade') ELSE NULL END;

    -- Janela 2
    v_nd2 := CASE
      WHEN COALESCE(v_prev_data->1->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
       AND LEFT(v_prev_data->1->>'data',10)::date > CURRENT_DATE
      THEN LEFT(v_prev_data->1->>'data',10)::date
      ELSE NULL END;
    v_nq2 := CASE WHEN v_nd2 IS NOT NULL THEN public.fn_safe_int(v_prev_data->1->>'quantidade') ELSE NULL END;

    -- Janela 3
    v_nd3 := CASE
      WHEN COALESCE(v_prev_data->2->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
       AND LEFT(v_prev_data->2->>'data',10)::date > CURRENT_DATE
      THEN LEFT(v_prev_data->2->>'data',10)::date
      ELSE NULL END;
    v_nq3 := CASE WHEN v_nd3 IS NOT NULL THEN public.fn_safe_int(v_prev_data->2->>'quantidade') ELSE NULL END;

    UPDATE public.produtos_padronizacao_variantes
       SET stock_quantity=v_stock,
           next_date_1=v_nd1, next_quantity_1=v_nq1,
           next_date_2=v_nd2, next_quantity_2=v_nq2,
           next_date_3=v_nd3, next_quantity_3=v_nq3,
           updated_at=now()
     WHERE supplier_id=v_ASIA AND variant_reference=r.supplier_reference;
    GET DIAGNOSTICS v_up = ROW_COUNT;

    IF v_up>0 THEN v_applied:=v_applied+1; ELSE v_missing:=v_missing+1; END IF;

    UPDATE public.supplier_products_raw
       SET stock_status='processed'::supplier_raw_status, stock_synced_at=now()
     WHERE id=r.id;
  END LOOP;

  RETURN jsonb_build_object(
    'success',true,'supplier','ASIA','vistos',v_seen,'aplicados',v_applied,
    'variante_inexistente',v_missing,
    'fix_b07','janelas_2_3_processadas',
    'guard_silver','datas_passadas_NULL_no_Silver_e_Gold',
    'segundos',round(extract(epoch FROM clock_timestamp()-v_t0)::numeric,1)
  );
END;
$function$
;

-- fn_promote_customization_to_gold(uuid)
-- md5(pg_get_functiondef) em producao: a8fa4e0f5a1599d2685856efe2718933
CREATE OR REPLACE FUNCTION public.fn_promote_customization_to_gold(p_supplier_id uuid DEFAULT 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ins   int := 0; v_skip int := 0; v_prod int := 0;
  v_rec   RECORD; v_scr   RECORD;
  v_pos   int; v_i int;
  v_pid   uuid;
  v_area  text; v_loc text; v_comp text;
  v_hand  numeric; v_tcopt text; v_tcopts text;
  v_raw   text; v_ac2 numeric;
  v_mq    numeric; v_pr numeric;
  v_minqt numeric[]; v_prcs numeric[];
BEGIN
  FOR v_rec IN
    SELECT DISTINCT ON ((spr.raw_data->>'ProdReference'))
      (spr.raw_data->>'ProdReference') AS prod_ref, spr.raw_data
    FROM supplier_products_raw spr
    WHERE spr.supplier_id = p_supplier_id
      AND (spr.raw_data->>'Area1') IS NOT NULL
      AND (spr.raw_data->>'CustomizationTypes') IS NOT NULL
    ORDER BY (spr.raw_data->>'ProdReference'), spr.updated_at DESC
  LOOP
    SELECT id INTO v_pid FROM products WHERE sku = v_rec.prod_ref LIMIT 1;
    IF v_pid IS NULL THEN v_skip:=v_skip+1; CONTINUE; END IF;
    v_prod := v_prod+1;

    FOR v_pos IN 1..8 LOOP
      v_area  := v_rec.raw_data->>(  'Area'||v_pos::text);
      EXIT WHEN v_area IS NULL OR v_area='';
      v_loc   := COALESCE(v_rec.raw_data->>(  'Location'||v_pos::text),'');
      v_comp  := COALESCE(v_rec.raw_data->>(  'Component'||v_pos::text),'');
      v_raw   := SPLIT_PART(COALESCE(v_rec.raw_data->>(  'HandlingCosts'||v_pos::text),'0'),' ',1);
      BEGIN v_hand := REPLACE(v_raw,',','.')::numeric;
        EXCEPTION WHEN others THEN v_hand := 0; END;
      v_tcopts := v_rec.raw_data->>(  'TableCodesOptions'||v_pos::text);
      CONTINUE WHEN v_tcopts IS NULL OR v_tcopts='';

      FOREACH v_tcopt IN ARRAY string_to_array(v_tcopts,', ')
      LOOP
        v_tcopt := trim(v_tcopt);
        CONTINUE WHEN v_tcopt='';
        SELECT * INTO v_scr FROM supplier_customization_raw
        WHERE supplier_id=p_supplier_id AND table_code_option=v_tcopt LIMIT 1;
        IF NOT FOUND THEN v_skip:=v_skip+1; CONTINUE; END IF;

        BEGIN v_ac2:=REPLACE(COALESCE(v_scr.raw_data->>'TableMaxAreaCM2','0'),',','.')::numeric;
          EXCEPTION WHEN others THEN v_ac2:=0; END;

        v_minqt:=ARRAY[]::numeric[]; v_prcs:=ARRAY[]::numeric[];
        FOR v_i IN 1..15 LOOP
          v_raw := v_scr.raw_data->>(  'MinQt'||v_i::text);
          EXIT WHEN v_raw IS NULL;
          BEGIN
            v_mq:=REPLACE(v_raw,',','.')::numeric;
            v_pr:=REPLACE(COALESCE(v_scr.raw_data->>(  'Price'||v_i::text),'0'),',','.')::numeric;
            v_minqt:=v_minqt||v_mq; v_prcs:=v_prcs||v_pr;
          EXCEPTION WHEN others THEN EXIT;
          END;
        END LOOP;

        INSERT INTO product_customization_prices(
          id,product_id,service_code,table_code,component,location,
          handling_cost,table_max_area_cm2,max_stitches,min_qty,price,currency,created_at,updated_at
        ) VALUES(
          gen_random_uuid(),v_pid,v_tcopt,
          COALESCE(v_scr.table_code, split_part(v_tcopt,'-',1)||'-'||split_part(v_tcopt,'-',2)),
          v_comp,v_loc,v_hand,v_ac2,
          COALESCE((v_scr.raw_data->>'MaxStitches')::integer,0),
          v_minqt,v_prcs,'BRL',NOW(),NOW()
        )
        ON CONFLICT(product_id,service_code,table_code,component,location)
        DO UPDATE SET
          handling_cost=EXCLUDED.handling_cost,
          table_max_area_cm2=EXCLUDED.table_max_area_cm2,
          min_qty=EXCLUDED.min_qty,price=EXCLUDED.price,updated_at=NOW();
        v_ins:=v_ins+1;
      END LOOP;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'products_processed',v_prod,
    'records_inserted_or_updated',v_ins,
    'skipped',v_skip
  );
END;
$function$
;

-- fn_purge_expired_restock_dates(boolean)
-- md5(pg_get_functiondef) em producao: a52bff32213a8584945bf7818b2ff92b
CREATE OR REPLACE FUNCTION public.fn_purge_expired_restock_dates(p_dry_run boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_pv_nd1  int:=0; v_pv_nd2 int:=0; v_pv_nd3 int:=0;
    v_pv_nd4  int:=0; v_pv_nd5 int:=0; v_pv_nd6 int:=0;
    v_vss_nd1 int:=0; v_vss_nd2 int:=0; v_vss_nd3 int:=0;
    v_vss_nd4 int:=0; v_vss_nd5 int:=0; v_vss_nd6 int:=0;
    v_silver  int:=0; v_inactive int:=0;
    v_today   date := CURRENT_DATE;
    v_t0      timestamptz := clock_timestamp();
BEGIN
    IF NOT pg_try_advisory_xact_lock(hashtext('fn_purge_expired_restock_dates')::bigint) THEN
        RETURN jsonb_build_object('skipped','lock_ocupado','ts',now());
    END IF;
    PERFORM set_config('app.bulk_import_mode','true',true);
    PERFORM set_config('app.write_source','pipeline_cleanup',true);

    -- Diagnóstico
    SELECT COUNT(CASE WHEN next_date_1<v_today AND next_date_1 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_2<v_today AND next_date_2 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_3<v_today AND next_date_3 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_4<v_today AND next_date_4 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_5<v_today AND next_date_5 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_6<v_today AND next_date_6 IS NOT NULL THEN 1 END)
    INTO v_pv_nd1,v_pv_nd2,v_pv_nd3,v_pv_nd4,v_pv_nd5,v_pv_nd6 FROM product_variants;

    SELECT COUNT(CASE WHEN next_date_1<v_today AND next_date_1 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_2<v_today AND next_date_2 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_3<v_today AND next_date_3 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_4<v_today AND next_date_4 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_5<v_today AND next_date_5 IS NOT NULL THEN 1 END),
           COUNT(CASE WHEN next_date_6<v_today AND next_date_6 IS NOT NULL THEN 1 END)
    INTO v_vss_nd1,v_vss_nd2,v_vss_nd3,v_vss_nd4,v_vss_nd5,v_vss_nd6 FROM variant_supplier_sources;

    SELECT COUNT(*) INTO v_silver FROM produtos_padronizacao_variantes
    WHERE next_date_1 IS NOT NULL AND next_date_1 < v_today;

    SELECT COUNT(*) INTO v_inactive FROM product_variants
    WHERE is_active=false AND (next_date_1 IS NOT NULL OR next_date_2 IS NOT NULL);

    IF p_dry_run THEN
        RETURN jsonb_build_object('dry_run',true,
            'pv',  jsonb_build_object('nd1',v_pv_nd1,'nd2',v_pv_nd2,'nd3',v_pv_nd3,'nd4',v_pv_nd4,'nd5',v_pv_nd5,'nd6',v_pv_nd6),
            'vss', jsonb_build_object('nd1',v_vss_nd1,'nd2',v_vss_nd2,'nd3',v_vss_nd3,'nd4',v_vss_nd4,'nd5',v_vss_nd5,'nd6',v_vss_nd6),
            'silver_expiradas',v_silver,'inactive_with_dates',v_inactive,'cutoff_date',v_today);
    END IF;

    -- PV (janelas 1-6)
    UPDATE product_variants SET next_date_1=NULL,next_quantity_1=NULL,updated_at=now() WHERE next_date_1 IS NOT NULL AND next_date_1<v_today;
    UPDATE product_variants SET next_date_2=NULL,next_quantity_2=NULL,updated_at=now() WHERE next_date_2 IS NOT NULL AND next_date_2<v_today;
    UPDATE product_variants SET next_date_3=NULL,next_quantity_3=NULL,updated_at=now() WHERE next_date_3 IS NOT NULL AND next_date_3<v_today;
    UPDATE product_variants SET next_date_4=NULL,next_quantity_4=NULL,updated_at=now() WHERE next_date_4 IS NOT NULL AND next_date_4<v_today;
    UPDATE product_variants SET next_date_5=NULL,next_quantity_5=NULL,updated_at=now() WHERE next_date_5 IS NOT NULL AND next_date_5<v_today;
    UPDATE product_variants SET next_date_6=NULL,next_quantity_6=NULL,updated_at=now() WHERE next_date_6 IS NOT NULL AND next_date_6<v_today;

    -- VSS (janelas 1-6)
    UPDATE variant_supplier_sources SET next_date_1=NULL,next_quantity_1=NULL,updated_at=now() WHERE next_date_1 IS NOT NULL AND next_date_1<v_today;
    UPDATE variant_supplier_sources SET next_date_2=NULL,next_quantity_2=NULL,updated_at=now() WHERE next_date_2 IS NOT NULL AND next_date_2<v_today;
    UPDATE variant_supplier_sources SET next_date_3=NULL,next_quantity_3=NULL,updated_at=now() WHERE next_date_3 IS NOT NULL AND next_date_3<v_today;
    UPDATE variant_supplier_sources SET next_date_4=NULL,next_quantity_4=NULL,updated_at=now() WHERE next_date_4 IS NOT NULL AND next_date_4<v_today;
    UPDATE variant_supplier_sources SET next_date_5=NULL,next_quantity_5=NULL,updated_at=now() WHERE next_date_5 IS NOT NULL AND next_date_5<v_today;
    UPDATE variant_supplier_sources SET next_date_6=NULL,next_quantity_6=NULL,updated_at=now() WHERE next_date_6 IS NOT NULL AND next_date_6<v_today;

    -- SILVER: rede de segurança contra re-injeção via Medallion tick
    UPDATE produtos_padronizacao_variantes
    SET next_date_1=NULL,next_quantity_1=NULL,next_date_2=NULL,next_quantity_2=NULL,
        next_date_3=NULL,next_quantity_3=NULL,updated_at=now()
    WHERE (next_date_1 IS NOT NULL AND next_date_1<v_today)
       OR (next_date_2 IS NOT NULL AND next_date_2<v_today)
       OR (next_date_3 IS NOT NULL AND next_date_3<v_today);

    -- Pares incoerentes
    UPDATE product_variants SET next_quantity_1=NULL WHERE next_date_1 IS NULL AND next_quantity_1 IS NOT NULL;
    UPDATE variant_supplier_sources SET next_quantity_1=NULL WHERE next_date_1 IS NULL AND next_quantity_1 IS NOT NULL;

    -- PASSO 4: inativas
    UPDATE product_variants SET
        next_date_1=NULL,next_quantity_1=NULL,next_date_2=NULL,next_quantity_2=NULL,
        next_date_3=NULL,next_quantity_3=NULL,next_date_4=NULL,next_quantity_4=NULL,
        next_date_5=NULL,next_quantity_5=NULL,next_date_6=NULL,next_quantity_6=NULL,
        updated_at=now()
    WHERE is_active=false AND (next_date_1 IS NOT NULL OR next_date_2 IS NOT NULL
        OR next_date_3 IS NOT NULL OR next_date_4 IS NOT NULL);

    RETURN jsonb_build_object('success',true,
        'pv_limpos',  jsonb_build_object('nd1',v_pv_nd1,'nd2',v_pv_nd2,'nd3',v_pv_nd3,'nd4',v_pv_nd4,'nd5',v_pv_nd5,'nd6',v_pv_nd6),
        'vss_limpos', jsonb_build_object('nd1',v_vss_nd1,'nd2',v_vss_nd2,'nd3',v_vss_nd3,'nd4',v_vss_nd4,'nd5',v_vss_nd5,'nd6',v_vss_nd6),
        'silver_limpos',v_silver,'inactive_cleaned',v_inactive,
        'cobertura','PV+VSS+SILVER+INATIVAS_6janelas',
        'segundos',round(extract(epoch FROM clock_timestamp()-v_t0)::numeric,2),'ts',now());
END;
$function$
;

-- fn_qa_scan_imageless_products()
-- md5(pg_get_functiondef) em producao: e852618cb57bc5b5f2beae046f54ddf8
CREATE OR REPLACE FUNCTION public.fn_qa_scan_imageless_products()
 RETURNS TABLE(total_violacoes bigint, alertas_novos bigint, alertas_resolvidos bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_novos bigint := 0;
  v_resolvidos bigint := 0;
  v_total bigint := 0;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT COALESCE(public.is_admin_or_above(auth.uid()), false) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  WITH resolvidos AS (
    UPDATE public.product_qa_image_alerts qa
    SET is_resolved = true,
        resolved_at = now(),
        resolution_notes = CASE
          WHEN COALESCE(p.is_deleted, false) THEN 'produto deletado'
          WHEN NOT COALESCE(p.is_active, false) THEN 'produto desativado'
          ELSE 'imagem detectada na varredura automática'
        END
    FROM public.products p
    WHERE qa.product_id = p.id
      AND qa.is_resolved = false
      AND (
        COALESCE(p.is_deleted, false)
        OR NOT COALESCE(p.is_active, false)
        OR EXISTS (
          SELECT 1 FROM public.product_images pi
          WHERE pi.product_id = p.id AND pi.is_active = true
        )
        OR COALESCE(p.primary_image_url, '') <> ''
        OR (jsonb_typeof(p.images) = 'array' AND jsonb_array_length(p.images) > 0)
      )
    RETURNING qa.id
  )
  SELECT count(*) INTO v_resolvidos FROM resolvidos;

  WITH novos AS (
    INSERT INTO public.product_qa_image_alerts
      (product_id, supplier_id, sku_promo, product_name, alert_type)
    SELECT p.id, p.supplier_id, COALESCE(p.sku_promo, p.sku), left(p.name, 200), 'active_without_image'
    FROM public.products p
    WHERE COALESCE(p.is_active, false)
      AND NOT COALESCE(p.is_deleted, false)
      AND NOT EXISTS (
        SELECT 1 FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.is_active = true
      )
      AND COALESCE(p.primary_image_url, '') = ''
      AND NOT (jsonb_typeof(p.images) = 'array' AND jsonb_array_length(p.images) > 0)
      AND NOT EXISTS (
        SELECT 1 FROM public.product_qa_image_alerts qa
        WHERE qa.product_id = p.id AND qa.is_resolved = false
      )
    ON CONFLICT DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO v_novos FROM novos;

  SELECT count(*) INTO v_total
  FROM public.product_qa_image_alerts
  WHERE is_resolved = false;

  RETURN QUERY SELECT v_total, v_novos, v_resolvidos;
END;
$function$
;

-- fn_recalcular_markup(text,uuid)
-- md5(pg_get_functiondef) em producao: be5c979d4a21ab39fe971cfa956b5455
CREATE OR REPLACE FUNCTION public.fn_recalcular_markup(p_nivel text, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_atualizados int;
BEGIN
    IF p_nivel NOT IN ('supplier','category','product','all') THEN
        RETURN jsonb_build_object('success', false, 'error', 'nivel_invalido');
    END IF;

    -- Informa pipeline para não travar locked_fields
    PERFORM set_config('app.write_source', 'pipeline', true);

    -- Atualiza sale_price diretamente com a mesma hierarquia do trigger
    -- Mais confiável que +/- delta pois não depende de detectar mudança
    UPDATE products p
    SET sale_price = ROUND(
        p.cost_price * (
            1 + COALESCE(
                -- 1. produto específico
                (SELECT mc.markup_percent
                 FROM markup_configurations mc
                 WHERE mc.is_active = true
                   AND (mc.product_id  IS NULL OR mc.product_id  = p.id)
                   AND (mc.category_id IS NULL OR mc.category_id = p.category_id)
                   AND (mc.supplier_id IS NULL OR mc.supplier_id = p.supplier_id)
                 ORDER BY
                   (CASE WHEN mc.product_id  IS NOT NULL THEN 1000 ELSE 0 END) +
                   (CASE WHEN mc.category_id IS NOT NULL THEN 100  ELSE 0 END) +
                   (CASE WHEN mc.supplier_id IS NOT NULL THEN 10   ELSE 0 END) DESC
                 LIMIT 1),
                -- 2. fallback: default_markup_percent do fornecedor
                (SELECT s.default_markup_percent
                 FROM suppliers s
                 WHERE s.id = p.supplier_id AND s.active = true),
                -- 3. fallback final
                115.0
            ) / 100.0
        ), 2
    )
    WHERE p.cost_price IS NOT NULL
      AND p.cost_price > 0
      AND CASE p_nivel
            WHEN 'supplier' THEN p.supplier_id = p_id
            WHEN 'category' THEN p.category_id = p_id
            WHEN 'product'  THEN p.id = p_id
            WHEN 'all'      THEN true
            ELSE false
          END;

    GET DIAGNOSTICS v_atualizados = ROW_COUNT;

    RETURN jsonb_build_object(
        'success',      true,
        'nivel',        p_nivel,
        'id_alvo',      p_id,
        'recalculados', v_atualizados
    );
END;
$function$
;

-- fn_recalculate_all_sale_prices(integer)
-- md5(pg_get_functiondef) em producao: 0b931a085eee4f1d9fb49eb729e5e756
CREATE OR REPLACE FUNCTION public.fn_recalculate_all_sale_prices(p_batch_size integer DEFAULT 500)
 RETURNS TABLE(processed integer, updated integer, errors integer, message text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_processed INTEGER := 0;
  v_updated INTEGER := 0;
  v_errors INTEGER := 0;
  v_record RECORD;
  v_new_price NUMERIC;
BEGIN
  FOR v_record IN 
    SELECT id, name, cost_price, sale_price  -- CORRIGIDO: base_price → cost_price
    FROM products
    WHERE cost_price IS NOT NULL AND cost_price > 0  -- CORRIGIDO: base_price → cost_price
    LIMIT p_batch_size
  LOOP
    BEGIN
      v_processed := v_processed + 1;
      v_new_price := fn_calculate_sale_price(v_record.id, 1, NULL);
      IF v_new_price IS NOT NULL AND v_new_price != COALESCE(v_record.sale_price, 0) THEN
        UPDATE products
        SET sale_price = v_new_price, updated_at = NOW()
        WHERE id = v_record.id;
        v_updated := v_updated + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_errors := v_errors + 1;
    END;
  END LOOP;
  RETURN QUERY SELECT v_processed, v_updated, v_errors,
    format('Processados: %s, Atualizados: %s, Erros: %s', v_processed, v_updated, v_errors);
END;
$function$
;

-- fn_refresh_sub_brand_counts()
-- md5(pg_get_functiondef) em producao: 26547ac933519ca8689aa41783fd8c82
CREATE OR REPLACE FUNCTION public.fn_refresh_sub_brand_counts()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    UPDATE supplier_sub_brands ssb
    SET products_count = (
        SELECT COUNT(DISTINCT p.id)
        FROM products p
        WHERE p.sub_brand_id = ssb.id
          AND p.is_active = true
    ),
    updated_at = now();
END;
$function$
;

-- fn_refresh_supplier_sync_timestamps()
-- md5(pg_get_functiondef) em producao: 153e0b4c48015413e2421ff8581001dd
CREATE OR REPLACE FUNCTION public.fn_refresh_supplier_sync_timestamps()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_updated int := 0;
BEGIN
  WITH updated AS (
    UPDATE suppliers s
    SET last_full_sync_at = vss_agg.max_sync
    FROM (
      SELECT supplier_id, MAX(last_synced_at) AS max_sync
      FROM variant_supplier_sources
      GROUP BY supplier_id
    ) vss_agg
    WHERE s.id = vss_agg.supplier_id
      AND s.sync_enabled = true
      AND (s.last_full_sync_at IS NULL OR s.last_full_sync_at < vss_agg.max_sync - INTERVAL '30 minutes')
    RETURNING s.id
  )
  SELECT COUNT(*) INTO v_updated FROM updated;

  RETURN jsonb_build_object('suppliers_updated', v_updated, 'executed_at', NOW());
END;
$function$
;

-- fn_relatorio_cores_pendentes()
-- md5(pg_get_functiondef) em producao: 3b6a0e0fb03ea1003f7b28de71a9f382
CREATE OR REPLACE FUNCTION public.fn_relatorio_cores_pendentes()
 RETURNS TABLE(tipo text, codigo text, nome text, quantidade bigint)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    -- Cores de fornecedor sem equivalência ativa
    RETURN QUERY
    SELECT 
        'Cor fornecedor sem equivalência'::TEXT,
        sc.code::TEXT,
        sc.name::TEXT,
        1::BIGINT
    FROM supplier_colors sc
    LEFT JOIN color_equivalences ce ON ce.supplier_color_id = sc.id AND ce.is_active = true
    WHERE ce.id IS NULL
      AND sc.is_active = true;

    -- Variantes Gold com color_id NULL e código de cor em attributes
    RETURN QUERY
    SELECT 
        'Código em variante sem mapeamento'::TEXT,
        (pv.attributes->>'codigo_cor')::TEXT,
        (pv.attributes->>'cor')::TEXT,
        COUNT(*)::BIGINT
    FROM product_variants pv
    WHERE pv.color_id IS NULL
      AND pv.is_active = true
      AND pv.attributes->>'codigo_cor' IS NOT NULL
    GROUP BY pv.attributes->>'codigo_cor', pv.attributes->>'cor';

    -- Variantes Gold com color_id NULL e nome de cor em attributes (sem código)
    RETURN QUERY
    SELECT 
        'Nome de cor sem mapeamento'::TEXT,
        NULL::TEXT,
        (pv.attributes->>'cor')::TEXT,
        COUNT(*)::BIGINT
    FROM product_variants pv
    WHERE pv.color_id IS NULL
      AND pv.is_active = true
      AND pv.attributes->>'codigo_cor' IS NULL
      AND pv.attributes->>'cor' IS NOT NULL
    GROUP BY pv.attributes->>'cor';
END;
$function$
;

-- fn_request_product_deactivation(uuid,text,text,text)
-- md5(pg_get_functiondef) em producao: 2806ff3226e152ba906fb787f708eefd
CREATE OR REPLACE FUNCTION public.fn_request_product_deactivation(p_product_id uuid, p_reason text, p_reason_code text DEFAULT 'manual'::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_p    products%ROWTYPE;
  v_uid  uuid := auth.uid();
  v_req  uuid;
  v_name text;
BEGIN
  -- Validar produto
  SELECT * INTO v_p FROM products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'produto_nao_encontrado');
  END IF;

  IF NOT v_p.is_active THEN
    RETURN jsonb_build_object('ok', false, 'error', 'produto_ja_inativo');
  END IF;

  -- Verificar se já existe solicitação pending para este produto
  IF EXISTS (
    SELECT 1 FROM product_deactivation_requests
    WHERE product_id = p_product_id AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ja_existe_solicitacao_pendente',
      'hint', 'Use fn_list_deactivation_requests() para ver pendentes');
  END IF;

  -- Nome do usuário solicitante
  SELECT COALESCE(raw_user_meta_data->>'full_name', email)
  INTO v_name FROM auth.users WHERE id = v_uid;

  INSERT INTO product_deactivation_requests (
    product_id, supplier_id, supplier_reference, product_name,
    reason, reason_code, notes,
    requested_by, requested_by_name, status
  )
  VALUES (
    p_product_id, v_p.supplier_id, v_p.supplier_reference, v_p.name,
    p_reason, p_reason_code, p_notes,
    v_uid, COALESCE(v_name,'sistema'), 'pending'
  )
  RETURNING id INTO v_req;

  RETURN jsonb_build_object(
    'ok', true,
    'request_id', v_req,
    'product_id', p_product_id,
    'product_name', v_p.name,
    'supplier_reference', v_p.supplier_reference,
    'status', 'pending',
    'message', 'Solicitação criada. Aguarda aprovação de administrador.'
  );
END;
$function$
;

-- fn_resync_all_category_counts()
-- md5(pg_get_functiondef) em producao: 22b4cda03fcdbf83d35cdd24a18c3fb3
CREATE OR REPLACE FUNCTION public.fn_resync_all_category_counts()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated integer := 0;
  v_color_inherited integer := 0;
BEGIN
  -- 1. Resync products_count via PCA
  UPDATE categories c
  SET products_count = COALESCE(sub.cnt, 0), updated_at = now()
  FROM (
    SELECT pca.category_id, COUNT(DISTINCT p.id) as cnt
    FROM product_category_assignments pca
    JOIN products p ON p.id = pca.product_id AND p.is_active = true
    GROUP BY pca.category_id
  ) sub
  WHERE c.id = sub.category_id AND c.products_count IS DISTINCT FROM sub.cnt;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- 2. Zerar categorias sem produtos
  UPDATE categories c
  SET products_count = 0, updated_at = now()
  WHERE c.products_count > 0
    AND NOT EXISTS (
      SELECT 1 FROM product_category_assignments pca
      JOIN products p ON p.id=pca.product_id AND p.is_active=true
      WHERE pca.category_id=c.id
    );

  -- 3. Restaurar visibilidade de categorias que ganharam produtos
  UPDATE categories c
  SET is_visible = true, updated_at = now()
  WHERE c.is_active = true AND c.is_visible = false AND c.products_count > 0;

  -- 4. Herdar color_hex de categorias novas sem cor (prevenção de gaps futuros)
  FOR v_color_inherited IN 2..6 LOOP
    UPDATE categories c
    SET color_hex = parent.color_hex, updated_at = now()
    FROM categories parent
    WHERE c.parent_id = parent.id
      AND c.level = v_color_inherited
      AND c.is_active = true
      AND c.color_hex IS NULL
      AND parent.color_hex IS NOT NULL;
  END LOOP;
  GET DIAGNOSTICS v_color_inherited = ROW_COUNT;

  RETURN jsonb_build_object(
    'updated_counts', v_updated,
    'color_inherited', v_color_inherited,
    'executed_at', now(),
    'total_visible', (SELECT COUNT(*) FROM categories WHERE is_active=true AND is_visible=true),
    'zero_color', (SELECT COUNT(*) FROM categories WHERE is_active=true AND color_hex IS NULL)
  );
END;
$function$
;

-- fn_ruptura_forecast_7_15_30()
-- md5(pg_get_functiondef) em producao: 41aa276ca1a04a4f92fe50bd2ab2182c
CREATE OR REPLACE FUNCTION public.fn_ruptura_forecast_7_15_30()
 RETURNS TABLE(horizonte_dias integer, novos_ruptura bigint, com_restock bigint, net_ruptura bigint, score_medio numeric, gap_total_un bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'acesso negado: funcao analitica requer papel admin'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY

  WITH alert AS (
    SELECT a.vss_id, a.cobertura_dias, a.score_composto, a.gap_unidades
    FROM public.mv_stock_rupture_alert a
  ),
  restock AS (
    SELECT vss.id AS vss_id,
           ARRAY[vss.next_quantity_1, vss.next_quantity_2, vss.next_quantity_3,
                 vss.next_quantity_4, vss.next_quantity_5, vss.next_quantity_6] AS qtys,
           ARRAY[vss.next_date_1, vss.next_date_2, vss.next_date_3,
                 vss.next_date_4, vss.next_date_5, vss.next_date_6] AS dates
    FROM public.variant_supplier_sources vss
  )
  SELECT h.horizonte_dias,
         c.novos_ruptura,
         c.com_restock,
         GREATEST(c.novos_ruptura - c.com_restock, 0) AS net_ruptura,
         c.score_medio,
         c.gap_total_un
  FROM (VALUES (7), (15), (30)) AS h(horizonte_dias)
  CROSS JOIN LATERAL (
    SELECT COUNT(*)::bigint AS novos_ruptura,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM restock r, generate_subscripts(r.qtys, 1) AS s(i)
             WHERE r.vss_id = alert.vss_id
               AND r.qtys[s.i] > 0
               AND r.dates[s.i] BETWEEN CURRENT_DATE AND CURRENT_DATE + h.horizonte_dias
           ))::bigint AS com_restock,
           ROUND(AVG(alert.score_composto), 1) AS score_medio,
           COALESCE(SUM(alert.gap_unidades), 0)::bigint AS gap_total_un
    FROM alert
    WHERE alert.cobertura_dias <= h.horizonte_dias
  ) c
  ORDER BY h.horizonte_dias;
END;
$function$
;

-- fn_site_flag_divergent(uuid)
-- md5(pg_get_functiondef) em producao: 9bfca2c204dc9d324b362cc5aa6d006c
CREATE OR REPLACE FUNCTION public.fn_site_flag_divergent(p_supplier uuid DEFAULT 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE v_flag int; v_clear int;
BEGIN
  WITH pairs AS (
    SELECT s.id,
      (SELECT array_agg(w) FROM unnest(regexp_split_to_array(lower(s.name),'\s+')) w WHERE length(w)>=4) AS s_tok,
      (SELECT array_agg(w) FROM unnest(regexp_split_to_array(lower(p.name),'\s+')) w WHERE length(w)>=4) AS a_tok,
      p.name AS api_name
    FROM public.produtos_site_padronizacao s
    JOIN public.produtos_padronizacao p
      ON p.supplier_id=s.supplier_id AND p.supplier_reference=s.supplier_reference
    WHERE s.supplier_id=p_supplier AND s.name IS NOT NULL AND p.name IS NOT NULL
  ),
  f AS (
    UPDATE public.produtos_site_padronizacao t
       SET status='rejected'::public.produtos_padronizacao_status,
           validation_errors=jsonb_build_object('api_divergente',true,'api_name',pr.api_name,
                                                 'motivo','site sem token>=4 em comum com produto da API (provavel pagina generica)'),
           updated_at=now()
      FROM pairs pr
     WHERE t.id=pr.id
       AND NOT (COALESCE(pr.s_tok,'{}') && COALESCE(pr.a_tok,'{}'))
       AND NOT (t.status='rejected' AND t.validation_errors ? 'api_divergente')
     RETURNING 1
  ),
  c AS (
    UPDATE public.produtos_site_padronizacao t
       SET status='standardized'::public.produtos_padronizacao_status,
           validation_errors=NULL, updated_at=now()
      FROM pairs pr
     WHERE t.id=pr.id
       AND (COALESCE(pr.s_tok,'{}') && COALESCE(pr.a_tok,'{}'))
       AND t.validation_errors ? 'api_divergente'
     RETURNING 1
  )
  SELECT (SELECT count(*) FROM f),(SELECT count(*) FROM c) INTO v_flag,v_clear;
  RETURN jsonb_build_object('rejeitados_divergentes',v_flag,'reabilitados',v_clear);
END $function$
;

-- fn_site_promote_to_gold(uuid,integer,boolean)
-- md5(pg_get_functiondef) em producao: 6f30133577e9620a7e574b3bcde03d4b
CREATE OR REPLACE FUNCTION public.fn_site_promote_to_gold(p_supplier uuid DEFAULT 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid, p_limit integer DEFAULT NULL::integer, p_only_new boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_linked integer:=0; v_phys_a integer:=0; v_phys_e integer:=0;
    v_props_b integer:=0; v_props_f integer:=0; v_rel integer:=0;
    v_xcat integer:=0; v_imgs integer:=0; v_promoted integer:=0;
BEGIN
    WITH lnk AS (
        SELECT s.id, p.product_id
        FROM public.produtos_site_padronizacao s
        JOIN public.produtos_padronizacao p
          ON p.supplier_id=s.supplier_id AND p.supplier_reference=s.supplier_reference
        WHERE s.supplier_id=p_supplier AND p.product_id IS NOT NULL
          AND s.product_id IS NULL AND s.status<>'rejected'
    )
    UPDATE public.produtos_site_padronizacao t
       SET product_id=lnk.product_id, updated_at=now()
      FROM lnk WHERE t.id=lnk.id;
    GET DIAGNOSTICS v_linked=ROW_COUNT;

    CREATE TEMP TABLE _scope ON COMMIT DROP AS
        SELECT s.* FROM public.produtos_site_padronizacao s
        WHERE s.supplier_id=p_supplier AND s.product_id IS NOT NULL
          AND s.status=CASE WHEN p_only_new
                            THEN 'standardized'::public.produtos_padronizacao_status
                            ELSE s.status END
          AND s.status<>'rejected'
        LIMIT COALESCE(p_limit,1000000000);

    IF NOT EXISTS (SELECT 1 FROM _scope) THEN
        RETURN jsonb_build_object('linked',v_linked,'note','nada_novo');
    END IF;

    INSERT INTO public.product_physical (product_id, diameter_cm)
        SELECT product_id, diameter_cm FROM _scope WHERE diameter_cm IS NOT NULL
        ON CONFLICT (product_id) DO UPDATE
            SET diameter_cm=COALESCE(public.product_physical.diameter_cm,EXCLUDED.diameter_cm), updated_at=now();
    GET DIAGNOSTICS v_phys_a=ROW_COUNT;

    INSERT INTO public.product_properties (product_id, property_code, property_value, source, raw_value)
        SELECT s.product_id, kv.code, kv.val, kv.src, kv.val FROM _scope s
        CROSS JOIN LATERAL (VALUES
            ('site_ficha_tecnica_pdf', s.datasheet_pdf_url, 'xbz_site'),
            ('site_modo_de_uso', s.usage_instructions, 'xbz_site'),
            ('site_disclaimer', s.disclaimer, 'xbz_site'),
            ('circumference_cm', s.circumference_cm::text, 'xbz_site'),
            ('site_categoria_path',(SELECT string_agg(c->>'nome',' > ' ORDER BY (c->>'nivel')::int)
                                    FROM jsonb_array_elements(COALESCE(s.categories,'[]'::jsonb)) c),'xbz_site'),
            ('site_url', s.source_url, 'xbz_site'),
            ('material_xbz_primary', NULLIF(public.extract_xbz_material_primary(
                upper(COALESCE(s.name,'')), upper(COALESCE(s.description,''))),''), 'xbz_extractor')
        ) AS kv(code,val,src)
        WHERE kv.val IS NOT NULL AND btrim(kv.val)<>''
        ON CONFLICT (product_id, property_code) DO UPDATE
            SET property_value=EXCLUDED.property_value, raw_value=EXCLUDED.raw_value,
                source=EXCLUDED.source, updated_at=now();
    GET DIAGNOSTICS v_props_b=ROW_COUNT;

    -- FIX 2026-06-22: ON CONFLICT DO NOTHING (sem especificar colunas) cobre AMBAS as
    -- constraints: a pairwise (product_id,related_product_id,relationship_type) E a
    -- canonical bidirecional (LEAST/GREATEST) idx_product_relationships_canonical_pair.
    -- A versão anterior usava ON CONFLICT (product_id,related_product_id,relationship_type)
    -- que ignorava o caso em que (B,A) já existe quando tentamos inserir (A,B).
    INSERT INTO public.product_relationships (product_id, related_product_id, relationship_type, is_active)
        SELECT DISTINCT s.product_id, rp.product_id, 'related', true FROM _scope s
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s.related_references,'[]'::jsonb)) rel
        JOIN public.produtos_padronizacao rp
          ON rp.supplier_id=s.supplier_id AND rp.supplier_reference=rel->>'codigo'
          AND rp.product_id IS NOT NULL
        WHERE (rel->>'codigo') IS NOT NULL AND rp.product_id<>s.product_id
        ON CONFLICT DO NOTHING;  -- FIX: cobre canonical pair index + pairwise index
    GET DIAGNOSTICS v_rel=ROW_COUNT;

    INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order)
        SELECT DISTINCT s.product_id, xcat.category_id, false, 995 FROM _scope s
        CROSS JOIN LATERAL public.classify_xbz_category(upper(COALESCE(s.name,''))) xcat
        WHERE xcat.confidence IN ('high','medium') AND xcat.category_id IS NOT NULL
          AND xcat.category_name<>'NÃO CLASSIFICADO' AND s.name IS NOT NULL
        ON CONFLICT (product_id, category_id) DO NOTHING;
    GET DIAGNOSTICS v_xcat=ROW_COUNT;

    INSERT INTO public.product_physical (product_id, weight_g, height_cm, width_cm, length_cm)
        SELECT product_id, weight_g::numeric, height_cm, width_cm, depth_cm FROM _scope
        WHERE weight_g IS NOT NULL OR height_cm IS NOT NULL OR width_cm IS NOT NULL OR depth_cm IS NOT NULL
        ON CONFLICT (product_id) DO UPDATE
            SET weight_g=COALESCE(public.product_physical.weight_g,EXCLUDED.weight_g),
                height_cm=COALESCE(public.product_physical.height_cm,EXCLUDED.height_cm),
                width_cm=COALESCE(public.product_physical.width_cm,EXCLUDED.width_cm),
                length_cm=COALESCE(public.product_physical.length_cm,EXCLUDED.length_cm),
                updated_at=now();
    GET DIAGNOSTICS v_phys_e=ROW_COUNT;

    INSERT INTO public.product_properties (product_id, property_code, property_value, source, raw_value)
        SELECT s.product_id, kv.code, kv.val, 'xbz_site', kv.val FROM _scope s
        CROSS JOIN LATERAL (VALUES
            ('site_cores_swatches', CASE WHEN jsonb_array_length(COALESCE(s.colors,'[]'::jsonb))>0 THEN s.colors::text ELSE NULL END),
            ('gravacao_medida', s.engraving_text),
            ('gravacao_comprimento_cm', s.engraving_length_cm::text),
            ('gravacao_largura_cm', s.engraving_width_cm::text),
            ('gravacao_local', NULLIF(s.engraving_location,'')),
            ('site_video_youtube_id', CASE WHEN s.has_video AND s.video_embed_id IS NOT NULL THEN s.video_embed_id ELSE NULL END),
            ('site_video_watch_url', CASE WHEN s.has_video AND s.video_watch_url IS NOT NULL THEN s.video_watch_url ELSE NULL END),
            ('site_imagens_urls', CASE WHEN jsonb_array_length(COALESCE(s.images,'[]'::jsonb))>0 THEN s.images::text ELSE NULL END)
        ) AS kv(code,val)
        WHERE kv.val IS NOT NULL AND btrim(kv.val)<>''
        ON CONFLICT (product_id, property_code) DO UPDATE
            SET property_value=EXCLUDED.property_value, raw_value=EXCLUDED.raw_value, updated_at=now();
    GET DIAGNOSTICS v_props_f=ROW_COUNT;

    INSERT INTO public.xbz_gallery_staging (
        sku, source_url, product_id, supplier_id,
        display_order, image_type, is_primary,
        source, status, cf_custom_id, cf_filename, image_slug, populated_at
    )
    SELECT DISTINCT
        s.supplier_reference,
        img->>'url_origem',
        s.product_id,
        p_supplier,
        (img->>'ordem')::integer,
        CASE WHEN (img->>'ordem')::integer=0 THEN 'main' ELSE 'gallery' END,
        (img->>'ordem')::integer=0,
        'site', 'pending',
        'xbz-'||lower(regexp_replace(s.supplier_reference,'[^a-zA-Z0-9]','-','g'))
            ||CASE WHEN (img->>'ordem')::integer=0 THEN '-main'
                   ELSE '-gal-'||lpad((img->>'ordem'),2,'0') END,
        lower(regexp_replace(s.supplier_reference,'[^a-zA-Z0-9]','-','g'))
            ||CASE WHEN (img->>'ordem')::integer=0 THEN '-main'
                   ELSE '-gal-'||lpad((img->>'ordem'),2,'0') END||'.jpg',
        lower(regexp_replace(s.supplier_reference,'[^a-zA-Z0-9]','-','g')),
        now()
    FROM _scope s
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s.images,'[]'::jsonb)) img
    WHERE (img->>'url_origem') IS NOT NULL AND btrim(img->>'url_origem')<>''
      AND (img->>'ordem')::integer BETWEEN 0 AND 9
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_imgs=ROW_COUNT;

    UPDATE public.produtos_site_padronizacao t
       SET status='promoted'::public.produtos_padronizacao_status,
           promoted_at=now(), updated_at=now()
    WHERE t.id IN (SELECT id FROM _scope);
    GET DIAGNOSTICS v_promoted=ROW_COUNT;

    RETURN jsonb_build_object(
        'linked',v_linked,'physical_diam',v_phys_a,'physical_dims',v_phys_e,
        'properties_b',v_props_b,'properties_f',v_props_f,
        'relationships',v_rel,'category_xbz',v_xcat,
        'imgs_staging',v_imgs,'promoted',v_promoted
    );
END $function$
;

-- fn_sm_enqueue_videos()
-- md5(pg_get_functiondef) em producao: dd98c99399ce886aeb10c40adeebbb68
CREATE OR REPLACE FUNCTION public.fn_sm_enqueue_videos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enfileirados int := 0;
BEGIN
  INSERT INTO video_import_queue (
    youtube_id,
    youtube_url,
    source_supplier,
    product_references,
    status
  )
  SELECT DISTINCT ON (pv.source_youtube_id)
    pv.source_youtube_id                AS youtube_id,
    pv.url_original                     AS youtube_url,
    'somarcas'                          AS source_supplier,
    ARRAY[p.supplier_reference]         AS product_references,
    'pending'                           AS status
  FROM product_videos pv
  JOIN products p ON p.id = pv.product_id
  WHERE pv.source_supplier = 'somarcas'
    AND pv.cloudflare_status = 'youtube'
    AND pv.source_youtube_id IS NOT NULL
    AND p.supplier_reference IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM video_import_queue viq
      WHERE viq.youtube_id = pv.source_youtube_id
        AND viq.source_supplier = 'somarcas'
    )
  ORDER BY pv.source_youtube_id, pv.created_at ASC;

  GET DIAGNOSTICS v_enfileirados = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok',            true,
    'enfileirados',  v_enfileirados,
    'fila_pendente', (SELECT COUNT(*) FROM video_import_queue
                       WHERE source_supplier = 'somarcas' AND status = 'pending')
  );
END;
$function$
;

-- fn_sm_link_video(uuid,text,text,text,text,text,integer)
-- md5(pg_get_functiondef) em producao: de19d6a2d86b503131aff4b69e1454f3
CREATE OR REPLACE FUNCTION public.fn_sm_link_video(p_queue_id uuid, p_youtube_id text, p_cf_stream_uid text, p_url_hls text, p_url_thumbnail text, p_url_embed text, p_duration_seconds integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated     int;
  v_product_ids uuid[];
  -- FIXED 2026-06-14: accountHash correto (era cd0f4eee...)
  v_cf_sub CONSTANT text := 'customer-ksi0mrlcw6rwzezz';
  v_hls       text;
  v_thumbnail text;
  v_embed     text;
BEGIN
  v_hls       := 'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/manifest/video.m3u8';
  v_thumbnail := 'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/thumbnails/thumbnail.jpg';
  v_embed     := 'https://iframe.cloudflarestream.com/' || p_cf_stream_uid;

  -- 1. Atualizar TODOS product_videos com o youtube_id
  WITH upd AS (
    UPDATE product_videos
    SET
      cloudflare_video_id = p_cf_stream_uid,
      url_stream          = v_embed,
      url_hls             = v_hls,
      url_thumbnail       = v_thumbnail,
      cloudflare_status   = 'ready',
      duration_seconds    = COALESCE(p_duration_seconds, duration_seconds),
      uploaded_at         = now(),
      updated_at          = now()
    WHERE source_youtube_id = p_youtube_id
      AND source_supplier   = 'somarcas'
      AND is_active         = true
    RETURNING product_id
  )
  SELECT array_agg(product_id) INTO v_product_ids FROM upd;
  
  v_updated := COALESCE(array_length(v_product_ids, 1), 0);

  -- 2. Atualizar products.videos JSONB cache
  IF v_product_ids IS NOT NULL THEN
    UPDATE products
    SET
      videos = (
        SELECT jsonb_agg(
          CASE
            WHEN entry->>'youtube_id' = p_youtube_id THEN
              jsonb_build_object(
                'id',          (SELECT id::text FROM product_videos
                                WHERE source_youtube_id = p_youtube_id 
                                  AND source_supplier = 'somarcas'
                                  AND product_id = products.id 
                                LIMIT 1),
                'youtube_id',  p_youtube_id,
                'cf_uid',      p_cf_stream_uid,
                'embed_url',   v_embed,
                'hls_url',     v_hls,
                'thumbnail',   v_thumbnail,
                'watch_url',   entry->>'watch_url',
                'is_primary',  (entry->>'is_primary')::boolean,
                'title',       entry->>'title',
                'plataforma',  'cloudflare_stream',
                'duration_s',  p_duration_seconds
              )
            ELSE entry
          END
          ORDER BY (entry->>'is_primary')::boolean DESC NULLS LAST
        )
        FROM jsonb_array_elements(videos) AS entry
      ),
      updated_at = now()
    WHERE id = ANY(v_product_ids)
      AND videos IS NOT NULL
      AND jsonb_array_length(videos) > 0;
  END IF;

  -- 3. Atualizar video_import_queue: linked
  UPDATE video_import_queue
  SET
    cloudflare_video_id         = p_cf_stream_uid,
    cloudflare_hls              = v_hls,
    cloudflare_thumbnail        = v_thumbnail,
    cloudflare_embed            = v_embed,
    cloudflare_duration_seconds = p_duration_seconds,
    status                      = 'linked',
    completed_at                = now()
  WHERE id = p_queue_id;

  RETURN jsonb_build_object(
    'ok',              true,
    'youtube_id',      p_youtube_id,
    'cf_stream_uid',   p_cf_stream_uid,
    'cf_subdomain',    v_cf_sub,
    'videos_updated',  v_updated,
    'products_affected', v_product_ids
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$function$
;

-- fn_sm_pipeline_health()
-- md5(pg_get_functiondef) em producao: 9fa590a4960bd8c34cffe2e0967d4b52
CREATE OR REPLACE FUNCTION public.fn_sm_pipeline_health()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
DECLARE
  v_sup   uuid := '841cd690-210a-422a-908c-7676828db272';
  v_jina  text;
  v_cook  text;
  v_res   jsonb;
BEGIN
  -- Verificar Vault secrets (sem expor valores)
  BEGIN
    SELECT decrypted_secret INTO v_jina
    FROM vault.decrypted_secrets WHERE name='jina_api_key';
    SELECT decrypted_secret INTO v_cook
    FROM vault.decrypted_secrets WHERE name='sm_session_cookie';
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  SELECT jsonb_build_object(
    'ts', now(),
    'supplier', 'Só Marcas',
    'supplier_id', v_sup,

    -- ── Vault ─────────────────────────────────────────────────────────────
    'vault', jsonb_build_object(
      'jina_api_key',       CASE WHEN v_jina IS NULL OR v_jina LIKE '__PLACEHOLDER%'
                                 THEN 'placeholder/missing' ELSE 'ok' END,
      'sm_session_cookie',  CASE WHEN v_cook IS NULL OR v_cook LIKE '__PLACEHOLDER%'
                                 THEN 'placeholder/missing' ELSE 'ok' END
    ),

    -- ── Bronze ────────────────────────────────────────────────────────────
    'bronze', jsonb_build_object(
      'total',        (SELECT count(*) FROM supplier_products_raw WHERE supplier_id=v_sup),
      'site_pending', (SELECT count(*) FROM supplier_products_raw
                       WHERE supplier_id=v_sup AND site_status='pending'),
      'site_processing', (SELECT count(*) FROM supplier_products_raw
                          WHERE supplier_id=v_sup AND site_status='processing'),
      'site_processed',  (SELECT count(*) FROM supplier_products_raw
                          WHERE supplier_id=v_sup AND site_status='processed'),
      'site_failed',     (SELECT count(*) FROM supplier_products_raw
                          WHERE supplier_id=v_sup AND site_status='failed'),
      'site_skipped',    (SELECT count(*) FROM supplier_products_raw
                          WHERE supplier_id=v_sup AND site_status='skipped'),
      'site_promoted',   (SELECT count(*) FROM supplier_products_raw
                          WHERE supplier_id=v_sup AND site_promoted_at IS NOT NULL),
      'last_scraped_at', (SELECT max(site_scraped_at) FROM supplier_products_raw
                          WHERE supplier_id=v_sup),
      'pct_scraped', round(100.0 *
        (SELECT count(*) FROM supplier_products_raw
         WHERE supplier_id=v_sup AND site_status='processed') /
        NULLIF((SELECT count(*) FROM supplier_products_raw 
                WHERE supplier_id=v_sup AND site_status != 'skipped'), 0), 1),
      'errors_sample', (SELECT jsonb_agg(jsonb_build_object('codigo', raw_data->>'codigo',
                          'err', site_last_error, 'att', site_attempts))
                        FROM (SELECT raw_data, site_last_error, site_attempts
                              FROM supplier_products_raw
                              WHERE supplier_id=v_sup AND site_status='failed'
                              LIMIT 5) e)
    ),

    -- ── URL Map ───────────────────────────────────────────────────────────
    'url_map', jsonb_build_object(
      'total',           (SELECT count(*) FROM sm_site_url_map WHERE supplier_id=v_sup),
      'with_url',        (SELECT count(*) FROM sm_site_url_map
                          WHERE supplier_id=v_sup AND site_url IS NOT NULL),
      'without_site_id', (SELECT count(*) FROM sm_site_url_map
                          WHERE supplier_id=v_sup AND site_id IS NULL),
      'coverage_pct',    round(100.0 *
        (SELECT count(*) FROM sm_site_url_map WHERE supplier_id=v_sup AND site_url IS NOT NULL) /
        NULLIF((SELECT count(*) FROM supplier_products_raw WHERE supplier_id=v_sup), 0), 1),
      'by_source', (SELECT jsonb_object_agg(source, cnt)
                    FROM (SELECT source, count(*) AS cnt FROM sm_site_url_map
                          WHERE supplier_id=v_sup AND site_id IS NOT NULL
                          GROUP BY source) s),
      'search_status', (SELECT jsonb_object_agg(COALESCE(ss,'null'), cnt)
                        FROM (SELECT search_status AS ss, count(*) AS cnt
                              FROM sm_site_url_map
                              WHERE supplier_id=v_sup AND site_id IS NULL
                              GROUP BY ss) s)
    ),

    -- ── Gold ──────────────────────────────────────────────────────────────
    'gold', jsonb_build_object(
      'total_products',    (SELECT count(*) FROM products WHERE supplier_id=v_sup),
      'with_site_url',     (SELECT count(*) FROM products
                            WHERE supplier_id=v_sup AND supplier_product_url IS NOT NULL),
      'with_ncm',          (SELECT count(*) FROM products
                            WHERE supplier_id=v_sup AND ncm_code IS NOT NULL),
      'site_properties',   (SELECT count(*) FROM product_properties pp
                            JOIN products p ON p.id=pp.product_id
                            WHERE p.supplier_id=v_sup AND pp.source LIKE 'sm_site%'),
      'by_property_code',  (SELECT jsonb_object_agg(property_code, cnt)
                            FROM (SELECT pp.property_code, count(*) AS cnt
                                  FROM product_properties pp
                                  JOIN products p ON p.id=pp.product_id
                                  WHERE p.supplier_id=v_sup AND pp.source LIKE 'sm_site%'
                                  GROUP BY pp.property_code) s)
    ),

    -- ── Cron jobs ─────────────────────────────────────────────────────────
    'cron_jobs', (SELECT jsonb_agg(jsonb_build_object(
      'id', j.jobid, 'name', j.jobname, 'schedule', j.schedule, 'active', j.active,
      'last_run', jr.start_time, 'last_status', jr.status
    ))
    FROM cron.job j
    LEFT JOIN LATERAL (
      SELECT start_time, status FROM cron.job_run_details
      WHERE jobid = j.jobid ORDER BY start_time DESC LIMIT 1
    ) jr ON true
    WHERE j.jobname ILIKE '%sm%' OR j.command ILIKE '%sm%')

  ) INTO v_res;

  RETURN v_res;
END;
$function$
;

-- fn_sm_populate_colors()
-- md5(pg_get_functiondef) em producao: 1b5609c6a0ecc4277f4eff7cededc16d
CREATE OR REPLACE FUNCTION public.fn_sm_populate_colors()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total int;
  org_id  CONSTANT uuid := '5db5aee1-064b-4ef4-9193-345dcd8274ea';
  sup_id  CONSTANT uuid := '841cd690-210a-422a-908c-7676828db272';
BEGIN
  WITH similares AS (
    SELECT unnest(string_to_array(trim(both ';' from raw_data->>'produtos_similares'), ';')) AS bloco
    FROM supplier_products_raw
    WHERE supplier_id = sup_id AND source_channel = 'api_rest'
      AND raw_data->>'produtos_similares' IS NOT NULL
  ),
  parsed AS (
    SELECT upper(trim(split_part(bloco,'|',2))) AS hex, trim(split_part(bloco,'|',5)) AS titulo
    FROM similares WHERE bloco LIKE '%|%' AND split_part(bloco,'|',2) LIKE '#%'
  ),
  repr AS (
    SELECT DISTINCT ON (hex) hex, titulo
    FROM (SELECT hex, titulo, COUNT(*) n FROM parsed GROUP BY hex, titulo) t
    ORDER BY hex, n DESC
  ),
  cores AS (
    SELECT hex, titulo,
      COALESCE(
        upper(trim((regexp_match(titulo,
          E'- ([A-Z\\xC0-\\xD6\\xD8-\\xF6\\xF8-\\xFF][A-Z\\xC0-\\xD6\\xD8-\\xF6\\xF8-\\xFF/]{1,25})(?:\\s*-\\s*\\d|$)',
          'i'))[1])),
        upper(trim((regexp_match(titulo,
          '(PRETO|PRETA|BRANCO|BRANCA|AZUL|VERDE|VERMELHO|VERMELHA|AMARELO|AMARELA|LARANJA|ROSA|CINZA|BEGE|MARROM|DOURADO|DOURADA|PRATA|PRATEADO|TRANSPARENTE|CARAMELO|VINHO|TURQUESA|TERRACOTA|GRAFITE|NUDE|AREIA|AMADEIRADO|AMADEIRADA|NATURAL|OURO|BORDO|LILÁS|ROXO|ROXA|CREME)',
          'i'))[1])),
        hex  -- fallback
      ) AS cor_nome
    FROM repr
  )
  INSERT INTO supplier_colors (
    organization_id, supplier_id, name, code, hex_code, api_color_id,
    api_description, api_raw_data, source, is_active, is_available
  )
  SELECT org_id, sup_id,
    -- FIX: name legível = "NomeCor #RRGGBB" ou só "#RRGGBB" se nome não extraído
    CASE
      WHEN trim(left(cor_nome,40)) ~* '^#[0-9A-Fa-f]{6}$'
        THEN hex   -- fallback: sem nome extraído, usa hex
      ELSE initcap(lower(trim(left(cor_nome,40)))) || ' ' || hex
    END,
    hex,   -- code
    hex,   -- hex_code
    hex,   -- api_color_id
    trim(left(cor_nome, 40)),  -- api_description = nome extraído
    jsonb_build_object('hex', hex, 'titulo_origem', titulo, 'cor_extraida', trim(left(cor_nome,40))),
    'api_rest', true, true
  FROM cores
  ON CONFLICT (organization_id, supplier_id, name)
  DO UPDATE SET
    api_description = EXCLUDED.api_description,
    api_raw_data    = EXCLUDED.api_raw_data,
    updated_at      = NOW();

  GET DIAGNOSTICS v_total = ROW_COUNT;
  RETURN jsonb_build_object('status','ok','colors_upserted',v_total,'supplier','SO_MARCAS','fix','name_legivel_v2');
END;
$function$
;

-- fn_sm_populate_videos_from_site(uuid)
-- md5(pg_get_functiondef) em producao: 121326bee2b9d62f21150080772a9f0f
CREATE OR REPLACE FUNCTION public.fn_sm_populate_videos_from_site(p_supplier_id uuid DEFAULT '841cd690-210a-422a-908c-7676828db272'::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '60s'
AS $function$
DECLARE
  v_inseridos int := 0;
  v_t0        timestamptz := clock_timestamp();
BEGIN
  WITH videos_site AS (
    SELECT DISTINCT ON (youtube_id)
      spr.product_id,
      (regexp_match(spr.site_data->>'video_url', E'[?&]v=([A-Za-z0-9_-]{11})'))[1] AS youtube_id,
      spr.site_data->>'video_url'                                                    AS watch_url,
      p.name                                                                         AS nome_produto
    FROM supplier_products_raw spr
    JOIN products p ON p.id = spr.product_id
    WHERE spr.supplier_id = p_supplier_id
      AND spr.source_channel = 'api_rest'
      AND spr.site_data->>'video_url' IS NOT NULL
      AND spr.product_id IS NOT NULL
      AND (regexp_match(spr.site_data->>'video_url', E'[?&]v=([A-Za-z0-9_-]{11})'))[1] IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM product_videos pv2
        WHERE pv2.product_id = spr.product_id AND pv2.source_supplier = 'somarcas'
      )
    ORDER BY youtube_id, spr.updated_at DESC
  )
  INSERT INTO product_videos (
    product_id, cloudflare_video_id, url_stream, url_original,
    video_type, is_primary, display_order,
    source_supplier, source_youtube_id,
    title, cloudflare_status, is_active, organization_id
  )
  SELECT
    vs.product_id, 'sm_' || vs.youtube_id,
    'https://www.youtube.com/embed/' || vs.youtube_id,
    vs.watch_url, 'demo', true, 0, 'somarcas', vs.youtube_id,
    vs.nome_produto, 'youtube', true,
    '5db5aee1-064b-4ef4-9193-345dcd8274ea'
  FROM videos_site vs
  ON CONFLICT (product_id, cloudflare_video_id) DO NOTHING;  -- usa constraint existente

  GET DIAGNOSTICS v_inseridos = ROW_COUNT;

  UPDATE products p
  SET videos = (
    SELECT jsonb_agg(jsonb_build_object(
      'id', pv2.id, 'youtube_id', pv2.source_youtube_id,
      'embed_url', pv2.url_stream, 'watch_url', pv2.url_original,
      'is_primary', pv2.is_primary, 'title', pv2.title, 'plataforma', 'youtube'
    ) ORDER BY pv2.display_order)
    FROM product_videos pv2 WHERE pv2.product_id = p.id AND pv2.is_active = true
  )
  WHERE p.supplier_id = p_supplier_id
    AND EXISTS (SELECT 1 FROM product_videos pv3 WHERE pv3.product_id = p.id AND pv3.source_supplier = 'somarcas');

  RETURN jsonb_build_object('success', true, 'videos_inseridos', v_inseridos,
    'supplier', 'SO_MARCAS', 'segundos', round(extract(epoch FROM clock_timestamp()-v_t0)::numeric,2));
END;
$function$
;

-- fn_sm_promote_videos_from_site()
-- md5(pg_get_functiondef) em producao: ace01468ed259d0ded1b85515b735ced
CREATE OR REPLACE FUNCTION public.fn_sm_promote_videos_from_site()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inserted int := 0;
  v_demo_type_id uuid;
BEGIN
  SELECT id INTO v_demo_type_id FROM video_types WHERE code='demo' LIMIT 1;
  
  WITH sm_videos AS (
    SELECT 
      spr.supplier_sku,
      spr.site_data->>'video_url' AS video_url,
      regexp_replace(
        spr.site_data->>'video_url',
        '^.*[?&]v=([^&]+).*$', '\1'
      ) AS youtube_id
    FROM supplier_products_raw spr
    WHERE spr.supplier_id='841cd690-210a-422a-908c-7676828db272'
      AND spr.site_data->>'video_url' IS NOT NULL
      AND spr.site_data->>'video_url' LIKE '%youtube%'
  ),
  sm_with_product AS (
    SELECT DISTINCT ON (p.id, sv.youtube_id)
      sv.youtube_id,
      sv.video_url,
      sv.supplier_sku,
      p.id AS product_id
    FROM sm_videos sv
    JOIN products p ON p.supplier_reference = sv.supplier_sku
      AND p.supplier_id = '841cd690-210a-422a-908c-7676828db272'
    WHERE NOT EXISTS (
      SELECT 1 FROM product_videos pv
      WHERE pv.product_id = p.id
        AND pv.source_youtube_id = sv.youtube_id
    )
  ),
  ins AS (
    INSERT INTO product_videos (
      product_id,
      cloudflare_video_id,
      url_stream,
      source_youtube_id,
      url_original,
      cloudflare_status,
      video_type,
      video_type_id,
      is_primary,
      display_order,
      source_supplier,
      is_active
    )
    SELECT 
      swp.product_id,
      'sm_' || swp.youtube_id,
      'https://www.youtube.com/embed/' || swp.youtube_id,
      swp.youtube_id,
      swp.video_url,
      'youtube',
      'demo',
      v_demo_type_id,
      true,
      0,
      'somarcas',
      true
    FROM sm_with_product swp
    ON CONFLICT DO NOTHING
    RETURNING id
  )
  SELECT COUNT(*) INTO v_inserted FROM ins;
  
  RETURN jsonb_build_object(
    'ok', true,
    'inserted', v_inserted,
    'total_sm_videos_now', (SELECT COUNT(*) FROM product_videos pv 
                            JOIN products p ON p.id=pv.product_id 
                            WHERE p.supplier_id='841cd690-210a-422a-908c-7676828db272')
  );
END;
$function$
;

-- fn_sm_session_check()
-- md5(pg_get_functiondef) em producao: 7c1de5b28c064c9e9cad4580fa87a0eb
CREATE OR REPLACE FUNCTION public.fn_sm_session_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
DECLARE
  v_cookie       text;
  v_is_real      boolean := false;
  v_last_auth    timestamptz;
  v_price_count  int;
  v_status       text;
  v_alerta       text;
BEGIN
  -- 1. Lê o cookie do Vault
  BEGIN
    SELECT decrypted_secret INTO v_cookie
    FROM vault.decrypted_secrets WHERE name='sm_session_cookie' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN v_cookie := NULL;
  END;

  -- 2. Verifica se é real (não placeholder)
  v_is_real := (v_cookie IS NOT NULL
                AND v_cookie NOT LIKE '__PLACEHOLDER%'
                AND length(btrim(v_cookie)) > 20);

  -- 3. Conta produtos com price_tiers gravados (scraping autenticado)
  SELECT count(*) INTO v_price_count
  FROM product_properties pp
  JOIN products p ON p.id = pp.product_id
  WHERE p.supplier_id = '841cd690-210a-422a-908c-7676828db272'
    AND pp.property_code = 'price_tiers_sm'
    AND pp.source = 'sm_site_scraping_auth';

  -- 4. Último scraping autenticado
  SELECT max(spr.site_scraped_at) INTO v_last_auth
  FROM supplier_products_raw spr
  WHERE spr.supplier_id = '841cd690-210a-422a-908c-7676828db272'
    AND spr.site_data->>'is_authenticated' = 'true';

  -- 5. Determina status
  IF NOT v_is_real THEN
    v_status := 'sem_cookie';
    v_alerta := '⚠️ SM Session: Cookie não configurado (placeholder). '
             || 'Atualize via SM Session Sync para ativar scraping B2B '
             || '(preços por faixa + caixa master).';
  ELSIF v_last_auth IS NULL OR v_last_auth < now() - interval '48 hours' THEN
    v_status := 'cookie_possivelmente_expirado';
    v_alerta := '⚠️ SM Session: Nenhum scraping autenticado recente. '
             || 'Cookie pode ter expirado. Renove via SM Session Sync.';
  ELSE
    v_status := 'ativo';
    v_alerta := NULL;
  END IF;

  RETURN jsonb_strip_nulls(jsonb_build_object(
    'status',           v_status,
    'cookie_is_real',   v_is_real,
    'price_tiers_gold', v_price_count,
    'last_auth_scrape', v_last_auth,
    'alerta',           v_alerta,
    'ts',               now()
  ));
END;
$function$
;

-- fn_sm_site_enqueue(integer,integer,text,boolean)
-- md5(pg_get_functiondef) em producao: 8984dbde3c365a197cda79d5c6df3ea2
CREATE OR REPLACE FUNCTION public.fn_sm_site_enqueue(p_limit integer DEFAULT 5, p_stale_days integer DEFAULT 7, p_jina_key text DEFAULT NULL::text, p_with_auth boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault', 'extensions', 'net'
AS $function$
DECLARE
  v_sup       uuid := '841cd690-210a-422a-908c-7676828db272';
  rec         record;
  v_req       bigint;
  v_n         int    := 0;
  v_jina_key  text   := p_jina_key;
  v_sm_cookie text;
  v_headers   jsonb;
  v_endpoint  text;
BEGIN

  -- 1. Vault: Jina API key
  IF v_jina_key IS NULL OR v_jina_key = '' THEN
    BEGIN
      SELECT decrypted_secret INTO v_jina_key
      FROM vault.decrypted_secrets WHERE name = 'jina_api_key' LIMIT 1;
      IF v_jina_key LIKE '__PLACEHOLDER%' THEN v_jina_key := NULL; END IF;
    EXCEPTION WHEN OTHERS THEN v_jina_key := NULL;
    END;
  END IF;

  -- 2. Vault: cookie SM (só se auth)
  IF p_with_auth THEN
    BEGIN
      SELECT decrypted_secret INTO v_sm_cookie
      FROM vault.decrypted_secrets WHERE name = 'sm_session_cookie' LIMIT 1;
      IF v_sm_cookie LIKE '__PLACEHOLDER%' THEN v_sm_cookie := NULL; END IF;
    EXCEPTION WHEN OTHERS THEN v_sm_cookie := NULL;
    END;
  END IF;

  -- 3. Watchdog: liberta 'processing' travado > 45 min
  UPDATE supplier_products_raw
    SET site_status = 'pending', site_fetch_req_id = NULL
  WHERE supplier_id = v_sup
    AND site_status = 'processing'
    AND COALESCE(site_enqueued_at, now() - interval '2 hours')
        < now() - interval '45 minutes';

  -- 4. Headers Jina
  v_headers := jsonb_build_object('Accept', 'text/markdown');
  IF v_jina_key IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('Authorization', 'Bearer ' || v_jina_key);
  END IF;
  IF v_sm_cookie IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('X-Set-Cookie', v_sm_cookie);
  END IF;

  -- Label do endpoint para rastreabilidade
  IF p_with_auth AND v_sm_cookie IS NOT NULL THEN
    v_endpoint := 'r.jina.ai/somarcas.com.br[auth]';
  ELSE
    v_endpoint := 'r.jina.ai/somarcas.com.br[public]';
  END IF;

  -- 5. Iterar produtos elegíveis (têm site_id no URL map)
  FOR rec IN
    SELECT
      spr.id                  AS spr_id,
      spr.raw_data->>'codigo' AS codigo,
      m.site_url
    FROM supplier_products_raw spr
    JOIN public.sm_site_url_map m
      ON  m.supplier_id = v_sup
      AND m.codigo      = spr.raw_data->>'codigo'
    WHERE spr.supplier_id = v_sup
      AND m.site_id       IS NOT NULL
      AND m.site_url      IS NOT NULL
      AND spr.site_status <> 'processing'
      AND (
            spr.site_status = 'pending'
         OR (spr.site_status = 'failed'    AND COALESCE(spr.site_attempts, 0) < 5)
         OR (spr.site_status = 'processed'
             AND COALESCE(spr.site_scraped_at, '2000-01-01'::timestamptz)
                 < now() - make_interval(days => p_stale_days))
      )
    ORDER BY
      CASE spr.site_status WHEN 'pending' THEN 1 WHEN 'processed' THEN 2 ELSE 3 END,
      COALESCE(spr.site_scraped_at, '2000-01-01'::timestamptz)
    LIMIT p_limit
  LOOP
    -- Disparo assíncrono via pg_net
    SELECT net.http_get(
      url                  := 'https://r.jina.ai/' || rec.site_url,
      headers              := v_headers,
      timeout_milliseconds := 55000
    ) INTO v_req;

    UPDATE supplier_products_raw
      SET site_status       = 'processing',
          site_fetch_req_id = v_req,
          site_source_url   = rec.site_url,
          site_enqueued_at  = now(),
          source_channel    = 'site_scraping',
          source_endpoint   = v_endpoint
    WHERE id = rec.spr_id;

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$function$
;

-- fn_sm_site_promote(integer)
-- md5(pg_get_functiondef) em producao: f99158b7a010f9ba67e7b0b1f77076ec
CREATE OR REPLACE FUNCTION public.fn_sm_site_promote(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_sup        uuid := '841cd690-210a-422a-908c-7676828db272';
  rec          record;
  v_product_id uuid;
  v_n_url      int := 0;
  v_n_video    int := 0;
  v_n_spec     int := 0;
  v_n_prices   int := 0;
  v_n_master   int := 0;
  v_n_fotos    int := 0;
  v_n_total    int := 0;
  v_rows       int := 0;
  v_yt_id      text;
BEGIN
  FOR rec IN
    SELECT
      spr.id                    AS spr_id,
      spr.site_data             AS sd,
      spr.raw_data->>'codigo'   AS codigo,
      spr.product_id            AS fk_product_id,
      m.site_url                AS canonical_site_url
    FROM supplier_products_raw spr
    LEFT JOIN public.sm_site_url_map m
      ON  m.supplier_id = v_sup
      AND m.codigo      = spr.raw_data->>'codigo'
    WHERE spr.supplier_id    = v_sup
      AND spr.site_status    = 'processed'
      AND spr.site_data      IS NOT NULL
      -- Repromover se site_data mudou (hash diferente) ou nunca promoveu
      AND (spr.site_promoted_at IS NULL
           OR spr.site_promoted_at < spr.site_processed_at)
    ORDER BY spr.site_processed_at
    LIMIT p_limit
  LOOP
    -- ── Lookup product_id no Gold ──────────────────────────────────────────
    -- Path 1: FK direto (quando Bronze já tem product_id populado)
    v_product_id := rec.fk_product_id;

    -- Path 2: join por supplier_reference (fallback robusto)
    IF v_product_id IS NULL THEN
      SELECT p.id INTO v_product_id
      FROM products p
      WHERE p.supplier_id        = v_sup
        AND p.supplier_reference = rec.codigo
        AND COALESCE(p.is_deleted, false) = false
      LIMIT 1;
    END IF;

    -- Path 3: join por sku_promo (ex: Bronze tem codigo=AS-01900, Gold tem sku_promo=AS-01900)
    IF v_product_id IS NULL THEN
      SELECT p.id INTO v_product_id
      FROM products p
      WHERE p.supplier_id = v_sup
        AND p.sku_promo   = rec.codigo
        AND COALESCE(p.is_deleted, false) = false
      LIMIT 1;
    END IF;

    IF v_product_id IS NULL THEN CONTINUE; END IF;

    v_n_total := v_n_total + 1;

    -- ── A. supplier_product_url ────────────────────────────────────────────
    IF rec.canonical_site_url IS NOT NULL THEN
      UPDATE products
        SET supplier_product_url = rec.canonical_site_url,
            updated_at           = now()
      WHERE id = v_product_id
        AND COALESCE(supplier_product_url,'') <> rec.canonical_site_url;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_url := v_n_url + v_rows;
    END IF;

    -- ── B. Vídeo YouTube ──────────────────────────────────────────────────
    IF rec.sd->>'video_url' IS NOT NULL THEN
      v_yt_id := substring(rec.sd->>'video_url' FROM 'v=([A-Za-z0-9_-]+)');
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'video_youtube_url', rec.sd->>'video_url', 'sm_site_scraping', v_yt_id)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value,
            raw_value      = EXCLUDED.raw_value,
            source         = EXCLUDED.source
        WHERE product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value
           OR product_properties.source = 'sm_site_scraping';
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_video := v_n_video + v_rows;
    END IF;

    -- ── C. Spec técnica ───────────────────────────────────────────────────
    IF rec.sd->>'spec_tecnica_url' IS NOT NULL THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'spec_tecnica_url', rec.sd->>'spec_tecnica_url',
              'sm_site_scraping', rec.sd->>'spec_tecnica_url')
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, source = EXCLUDED.source
        WHERE product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_spec := v_n_spec + v_rows;
    END IF;

    -- ── D. Fotos CDN extras (array → JSON em properties) ─────────────────
    IF rec.sd->'fotos_cdn' IS NOT NULL
       AND jsonb_array_length(rec.sd->'fotos_cdn') > 0 THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'fotos_cdn_sm',
              (rec.sd->'fotos_cdn')::text, 'sm_site_scraping',
              jsonb_array_length(rec.sd->'fotos_cdn')::text || ' fotos')
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, source = EXCLUDED.source
        WHERE product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_fotos := v_n_fotos + v_rows;
    END IF;

    -- ── E. Price tiers (autenticado) ─────────────────────────────────────
    IF rec.sd->'price_tiers' IS NOT NULL
       AND jsonb_array_length(rec.sd->'price_tiers') > 0 THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'price_tiers_sm',
              (rec.sd->'price_tiers')::text, 'sm_site_scraping_auth',
              (rec.sd->'price_tiers')::text)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value,
            raw_value      = EXCLUDED.raw_value,
            source         = EXCLUDED.source;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_prices := v_n_prices + v_rows;
    END IF;

    -- ── F. Caixa Master (autenticado) ─────────────────────────────────────
    IF rec.sd->'caixa_master' IS NOT NULL THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'caixa_master_sm',
              (rec.sd->'caixa_master')::text, 'sm_site_scraping',
              (rec.sd->'caixa_master')::text)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, raw_value = EXCLUDED.raw_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_master := v_n_master + v_rows;

      -- Colunas diretas em products (só se nulos)
      UPDATE products
        SET box_quantity  = COALESCE(box_quantity,
                              CASE WHEN rec.sd->'caixa_master'->>'qtd' IS NOT NULL
                                   THEN (rec.sd->'caixa_master'->>'qtd')::int END),
            box_weight_kg = COALESCE(box_weight_kg,
                              CASE WHEN rec.sd->'caixa_master'->>'peso_kg' IS NOT NULL
                                   THEN (rec.sd->'caixa_master'->>'peso_kg')::numeric END),
            updated_at    = now()
      WHERE id = v_product_id
        AND (box_quantity IS NULL OR box_weight_kg IS NULL);
    END IF;

    -- ── G. NCM / IPI ─────────────────────────────────────────────────────
    IF (rec.sd->>'ncm_site') IS NOT NULL OR (rec.sd->>'ipi_site') IS NOT NULL THEN
      UPDATE products
        SET ncm_code   = COALESCE(ncm_code, rec.sd->>'ncm_site'),
            ipi_rate   = COALESCE(ipi_rate,
                           CASE WHEN rec.sd->>'ipi_site' IS NOT NULL
                                THEN (rec.sd->>'ipi_site')::numeric END),
            updated_at = now()
      WHERE id = v_product_id
        AND (ncm_code IS NULL OR ipi_rate IS NULL);
    END IF;

    -- ── Marca como promovido ──────────────────────────────────────────────
    UPDATE supplier_products_raw
      SET site_promoted_at = now()
    WHERE id = rec.spr_id;

  END LOOP;

  RETURN jsonb_build_object(
    'produtos_processados', v_n_total,
    'urls',      v_n_url,
    'videos',    v_n_video,
    'specs',     v_n_spec,
    'fotos_cdn', v_n_fotos,
    'precos',    v_n_prices,
    'caixa_master', v_n_master,
    'ts', now()
  );
END;
$function$
;

-- fn_sm_stock_guard()
-- md5(pg_get_functiondef) em producao: a3ea62d22b93623a44f99d0eee221e84
CREATE OR REPLACE FUNCTION public.fn_sm_stock_guard()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sm constant uuid := '841cd690-210a-422a-908c-7676828db272';
  v_unlocked int := 0;
  v_silver   int := 0;
  v_var      int := 0;
  v_gold     int := 0;
  v_vss      int := 0;
  v_pv_gold  int := 0;
  v_stockout int := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(74108922) THEN
    RETURN jsonb_build_object('skipped', 'lock_busy', 'ts', now());
  END IF;

  -- Identificar-se como pipeline (não gerar auto-locks no trigger de manual edits)
  PERFORM set_config('app.write_source', 'pipeline', true);

  -- 0. Auto-limpeza: stock_quantity lockado é sempre acidente
  UPDATE products
  SET locked_fields = array_remove(locked_fields, 'stock_quantity')
  WHERE supplier_id = v_sm
    AND 'stock_quantity' = ANY(COALESCE(locked_fields, '{}'));
  GET DIAGNOSTICS v_unlocked = ROW_COUNT;

  -- 1. Silver ← Bronze  [regex blindado: só ASCII 0-9, máx 9 dígitos = sem overflow int]
  UPDATE produtos_padronizacao pp
  SET stock_quantity = GREATEST((r.raw_data->>'estoque')::int, 0),
      updated_at = now()
  FROM supplier_products_raw r
  WHERE r.id = pp.raw_id
    AND pp.supplier_id = v_sm
    AND (r.raw_data->>'estoque') ~ '^[0-9]{1,9}$'
    AND pp.stock_quantity IS DISTINCT FROM GREATEST((r.raw_data->>'estoque')::int, 0);
  GET DIAGNOSTICS v_silver = ROW_COUNT;

  -- 2. Variantes Silver ← pai
  UPDATE produtos_padronizacao_variantes ppv
  SET stock_quantity = pp.stock_quantity,
      updated_at = now()
  FROM produtos_padronizacao pp
  WHERE ppv.pad_id = pp.id
    AND ppv.supplier_id = v_sm
    AND pp.stock_quantity IS NOT NULL
    AND ppv.stock_quantity IS DISTINCT FROM pp.stock_quantity;
  GET DIAGNOSTICS v_var = ROW_COUNT;

  -- 3. Gold products ← Bronze  [regex blindado]
  UPDATE products p
  SET stock_quantity = GREATEST((r.raw_data->>'estoque')::int, 0),
      updated_at = now()
  FROM produtos_padronizacao pp
  JOIN supplier_products_raw r ON r.id = pp.raw_id
  WHERE pp.product_id = p.id
    AND pp.supplier_id = v_sm
    AND (r.raw_data->>'estoque') ~ '^[0-9]{1,9}$'
    AND p.stock_quantity IS DISTINCT FROM GREATEST((r.raw_data->>'estoque')::int, 0)
    AND NOT ('stock_quantity' = ANY(COALESCE(p.locked_fields, '{}')));
  GET DIAGNOSTICS v_gold = ROW_COUNT;

  -- 4. NOVO: VSS ← Bronze (fonte do agregado do trigger fn_sync_product_stock_cache)
  --    Corrigir aqui ELIMINA a gangorra: trigger trg_sync_stock_from_vss
  --    reconsolida products.stock_quantity + is_stockout automaticamente.
  --    GREATEST respeita constraint chk_vss_quantity_positive.
  UPDATE variant_supplier_sources vss
  SET quantity = GREATEST((r.raw_data->>'estoque')::int, 0),
      updated_at = now()
  FROM product_variants pv
  JOIN produtos_padronizacao pp ON pp.product_id = pv.product_id
  JOIN supplier_products_raw r ON r.id = pp.raw_id
  WHERE vss.variant_id = pv.id
    AND vss.supplier_id = v_sm
    AND pp.supplier_id = v_sm
    AND (r.raw_data->>'estoque') ~ '^[0-9]{1,9}$'
    AND vss.quantity IS DISTINCT FROM GREATEST((r.raw_data->>'estoque')::int, 0);
  GET DIAGNOSTICS v_vss = ROW_COUNT;

  -- 5. NOVO: product_variants (Gold) ← Bronze
  --    Sem cascata: trigger trg_sync_stock_from_variant só dispara em is_active.
  UPDATE product_variants pv
  SET stock_quantity = GREATEST((r.raw_data->>'estoque')::int, 0),
      updated_at = now()
  FROM produtos_padronizacao pp
  JOIN supplier_products_raw r ON r.id = pp.raw_id
  WHERE pv.product_id = pp.product_id
    AND pp.supplier_id = v_sm
    AND (r.raw_data->>'estoque') ~ '^[0-9]{1,9}$'
    AND pv.stock_quantity IS DISTINCT FROM GREATEST((r.raw_data->>'estoque')::int, 0);
  GET DIAGNOSTICS v_pv_gold = ROW_COUNT;

  -- 6. NOVO: is_stockout residual (campo derivado: sempre coerente com stock)
  UPDATE products p
  SET is_stockout = (p.stock_quantity <= 0),
      updated_at = now()
  FROM produtos_padronizacao pp
  WHERE pp.product_id = p.id
    AND pp.supplier_id = v_sm
    AND p.is_stockout IS DISTINCT FROM (p.stock_quantity <= 0);
  GET DIAGNOSTICS v_stockout = ROW_COUNT;

  RETURN jsonb_build_object(
    'locks_cleaned',  v_unlocked,
    'silver_fixed',   v_silver,
    'variants_fixed', v_var,
    'gold_fixed',     v_gold,
    'vss_fixed',      v_vss,
    'pv_gold_fixed',  v_pv_gold,
    'stockout_fixed', v_stockout,
    'ts', now());
END;
$function$
;

-- fn_sm_url_map_build()
-- md5(pg_get_functiondef) em producao: d7ab75adeb514f9b0d827412c11536b6
CREATE OR REPLACE FUNCTION public.fn_sm_url_map_build()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault', 'extensions'
AS $function$
DECLARE
  v_sup      uuid := '841cd690-210a-422a-908c-7676828db272';
  v_seeded   int  := 0;
  v_resolved int  := 0;
  v_coverage numeric;
BEGIN

  -- ── STEP 1: Seed — insere todos os SM do Bronze no mapa (idempotente) ──
  -- Para cada produto, pré-popula com slug derivado do título canônico.
  -- site_id fica NULL até ser resolvido.
  INSERT INTO public.sm_site_url_map (
    supplier_id, codigo, slug, source, confidence
  )
  SELECT
    v_sup,
    raw_data->>'codigo'                           AS codigo,
    public.fn_slugify(raw_data->>'titulo')        AS slug,
    'bronze_seed',
    'low'    -- baixa confiança até termos o site_id real
  FROM supplier_products_raw
  WHERE supplier_id = v_sup
    AND (raw_data->>'codigo') IS NOT NULL
    AND btrim(raw_data->>'codigo') <> ''
  ON CONFLICT (supplier_id, codigo) DO UPDATE
    SET slug = COALESCE(sm_site_url_map.slug, EXCLUDED.slug)
    -- nunca sobrescreve slug já confirmado; só preenche NULL
  WHERE sm_site_url_map.slug IS NULL;

  GET DIAGNOSTICS v_seeded = ROW_COUNT;

  -- ── STEP 2: Similares parse ─────────────────────────────────────────────
  -- A. Explode produtos_similares em (codigo, site_id) via CTE
  -- B. JOIN com Bronze para obter o slug do título canônico
  -- C. UPSERT com site_id real + confidence='high'
  WITH

  raw_rows AS (
    SELECT raw_data->>'produtos_similares' AS sim_raw
    FROM supplier_products_raw
    WHERE supplier_id = v_sup
      AND raw_data->>'produtos_similares' IS NOT NULL
      AND raw_data->>'produtos_similares' NOT IN ('Nenhum', '', 'nenhum')
  ),

  -- Explode por ';'
  entries AS (
    SELECT btrim(entry) AS entry
    FROM raw_rows,
    LATERAL unnest(string_to_array(sim_raw, ';')) AS entry
    WHERE btrim(entry) <> ''
  ),

  -- Parse pipe-delimited: [codigo, hex, site_id, img, titulo]
  parsed AS (
    SELECT
      parts[1]                                          AS codigo,
      parts[3]                                          AS site_id_str
    FROM entries,
    LATERAL (SELECT string_to_array(entry, '|') AS parts) p
    WHERE array_length(string_to_array(entry, '|'), 1) >= 3
  ),

  -- Validar e desduplicar; descartar site_id=0 ou inválidos
  validated AS (
    SELECT DISTINCT ON (codigo)
      btrim(codigo) AS codigo,
      site_id_str::int AS site_id
    FROM parsed
    WHERE codigo IS NOT NULL
      AND btrim(codigo) <> ''
      AND codigo ~ '^[A-Z]{2,3}-[0-9]+'     -- formato esperado: AS-00610, IP-00503, KT-90397…
      AND site_id_str ~ '^[1-9][0-9]*$'     -- inteiro positivo (exclui 0)
    ORDER BY codigo, site_id_str::int DESC  -- pega o maior site_id em duplicatas (mais recente)
  ),

  -- JOIN com Bronze: slug derivado do título CANÔNICO (não abreviado do similares)
  enriched AS (
    SELECT
      v.codigo,
      v.site_id,
      COALESCE(
        public.fn_slugify(spr.raw_data->>'titulo'),  -- título completo do Bronze
        public.fn_slugify(v.codigo)                  -- fallback: slug do próprio código
      ) AS slug_canonico
    FROM validated v
    LEFT JOIN supplier_products_raw spr
      ON  spr.supplier_id = v_sup
      AND spr.raw_data->>'codigo' = v.codigo
  )

  INSERT INTO public.sm_site_url_map (
    supplier_id, codigo, site_id, slug, source, confidence, last_verified_at
  )
  SELECT
    v_sup, e.codigo, e.site_id, e.slug_canonico, 'produtos_similares', 'high', now()
  FROM enriched e
  ON CONFLICT (supplier_id, codigo) DO UPDATE
    SET
      site_id          = EXCLUDED.site_id,
      slug             = EXCLUDED.slug,
      source           = EXCLUDED.source,
      confidence       = EXCLUDED.confidence,
      last_verified_at = EXCLUDED.last_verified_at
    -- Atualiza sempre que a nova fonte tem site_id confirmado
    WHERE sm_site_url_map.site_id IS DISTINCT FROM EXCLUDED.site_id
       OR sm_site_url_map.slug    IS DISTINCT FROM EXCLUDED.slug;

  GET DIAGNOSTICS v_resolved = ROW_COUNT;

  -- ── STEP 3: Cobertura ──────────────────────────────────────────────────
  SELECT round(100.0 *
    (SELECT count(*) FROM public.sm_site_url_map
     WHERE supplier_id=v_sup AND site_id IS NOT NULL)
    /
    NULLIF((SELECT count(*) FROM supplier_products_raw WHERE supplier_id=v_sup), 0)
  , 1)
  INTO v_coverage;

  RETURN jsonb_build_object(
    'step1_seed_upserted',   v_seeded,
    'step2_resolved',        v_resolved,
    'total_in_map',          (SELECT count(*) FROM sm_site_url_map WHERE supplier_id=v_sup),
    'with_site_id',          (SELECT count(*) FROM sm_site_url_map WHERE supplier_id=v_sup AND site_id IS NOT NULL),
    'without_site_id',       (SELECT count(*) FROM sm_site_url_map WHERE supplier_id=v_sup AND site_id IS NULL),
    'coverage_pct',          v_coverage,
    'bronze_total',          (SELECT count(*) FROM supplier_products_raw WHERE supplier_id=v_sup),
    'ts',                    now()
  );
END;
$function$
;

-- fn_sm_variant_coherence_guard()
-- md5(pg_get_functiondef) em producao: 596220264d7827c9d629c53e31c85f0a
CREATE OR REPLACE FUNCTION public.fn_sm_variant_coherence_guard()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_fixed int := 0;
BEGIN
  -- Advisory lock: evita execução concorrente (padrão do projeto)
  IF NOT pg_try_advisory_lock(74108912) THEN
    RETURN jsonb_build_object('status','locked','at',now());
  END IF;

  -- Reativa variantes de produtos SM ativos (coerência 1:1)
  UPDATE product_variants pv
  SET is_active = true, updated_at = now()
  FROM produtos_padronizacao_variantes ppv
  JOIN produtos_padronizacao pp ON pp.id = ppv.pad_id
  JOIN products p ON p.id = pp.product_id
  WHERE pv.id = ppv.variant_id
    AND pp.supplier_id = '841cd690-210a-422a-908c-7676828db272'
    AND p.is_active = true
    AND pv.is_active = false;
  GET DIAGNOSTICS v_fixed = ROW_COUNT;

  PERFORM pg_advisory_unlock(74108912);
  RETURN jsonb_build_object('status','ok','variants_reactivated',v_fixed,'at',now());
END;
$function$
;

-- fn_spot_detect_new_images(integer)
-- md5(pg_get_functiondef) em producao: ff77f50b3070f64e25e1f6b24efb09da
CREATE OR REPLACE FUNCTION public.fn_spot_detect_new_images(p_limit integer DEFAULT 200)
 RETURNS TABLE(ref text, filename text, cf_custom_id text, source_url text, product_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH bronze_imgs AS (
    SELECT DISTINCT ON (btrim(img_file))
      p.supplier_reference                                AS ref,
      btrim(img_file)                                     AS filename,
      'spot-' || LOWER(SPLIT_PART(btrim(img_file), '.', 1)) AS cf_custom_id,
      -- URL CORRETA: fotos/produtos, não cdn/media
      'https://www.spotgifts.com.br/fotos/produtos/'
        || btrim(img_file)                               AS source_url,
      p.id                                               AS product_id
    FROM supplier_products_raw spr
    JOIN products p ON spr.product_id = p.id
    CROSS JOIN LATERAL unnest(
      string_to_array(spr.raw_data->>'AllImageList', ',')
    ) AS img_file
    WHERE p.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
      AND spr.raw_data->>'AllImageList' IS NOT NULL
      AND btrim(img_file) != ''
    ORDER BY btrim(img_file)
  )
  SELECT
    bi.ref,
    bi.filename,
    bi.cf_custom_id,
    bi.source_url,
    bi.product_id
  FROM bronze_imgs bi
  WHERE NOT EXISTS (
    SELECT 1 FROM product_images pi
    WHERE pi.cloudflare_image_id = bi.cf_custom_id
  )
  LIMIT p_limit;
$function$
;

-- fn_spot_direct_stock_gold(jsonb)
-- md5(pg_get_functiondef) em producao: 0e21e14b25542893d258f7c8cd2de6b5
CREATE OR REPLACE FUNCTION public.fn_spot_direct_stock_gold(p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sid      CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_item     jsonb; v_sku text; v_vid uuid; v_qty int; v_vss_rows int;
  v_updated  int := 0; v_skipped int := 0; v_errors int := 0;
  v_errs     jsonb := '[]'::jsonb;
  -- Janelas raw (para VSS — sem filtro, auditorável)
  v_nq1 int; v_nq2 int; v_nq3 int; v_nq4 int; v_nq5 int; v_nq6 int;
  v_nd1 date; v_nd2 date; v_nd3 date; v_nd4 date; v_nd5 date; v_nd6 date;
  -- Janelas guardadas (para PV Gold — só datas futuras)
  v_gnq1 int; v_gnq2 int; v_gnq3 int;
  v_gnd1 date; v_gnd2 date; v_gnd3 date;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_direct_stock_gold: p_items deve ser array jsonb';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    BEGIN
      v_sku := NULLIF(TRIM(COALESCE(v_item->>'Sku',v_item->>'WebSku',v_item->>'sku',v_item->>'webSku')),'');
      IF v_sku IS NULL THEN v_skipped := v_skipped + 1; CONTINUE; END IF;

      SELECT vss.variant_id INTO v_vid FROM public.variant_supplier_sources vss
      WHERE vss.supplier_sku=v_sku AND vss.supplier_id=v_sid LIMIT 1;
      IF v_vid IS NULL THEN
        SELECT pv.id INTO v_vid FROM public.product_variants pv WHERE pv.supplier_sku=v_sku LIMIT 1;
      END IF;
      IF v_vid IS NULL THEN v_skipped := v_skipped + 1; CONTINUE; END IF;

      v_qty  := COALESCE(NULLIF(v_item->>'Quantity','')::int, 0);

      -- Raw (para VSS — sem guard)
      v_nq1:=CASE WHEN NULLIF(v_item->>'NextQuantity1','') IS NOT NULL THEN (v_item->>'NextQuantity1')::int END;
      v_nq2:=CASE WHEN NULLIF(v_item->>'NextQuantity2','') IS NOT NULL THEN (v_item->>'NextQuantity2')::int END;
      v_nq3:=CASE WHEN NULLIF(v_item->>'NextQuantity3','') IS NOT NULL THEN (v_item->>'NextQuantity3')::int END;
      v_nq4:=CASE WHEN NULLIF(v_item->>'NextQuantity4','') IS NOT NULL THEN (v_item->>'NextQuantity4')::int END;
      v_nq5:=CASE WHEN NULLIF(v_item->>'NextQuantity5','') IS NOT NULL THEN (v_item->>'NextQuantity5')::int END;
      v_nq6:=CASE WHEN NULLIF(v_item->>'NextQuantity6','') IS NOT NULL THEN (v_item->>'NextQuantity6')::int END;
      v_nd1:=CASE WHEN NULLIF(v_item->>'NextDate1','') IS NOT NULL THEN (v_item->>'NextDate1')::date END;
      v_nd2:=CASE WHEN NULLIF(v_item->>'NextDate2','') IS NOT NULL THEN (v_item->>'NextDate2')::date END;
      v_nd3:=CASE WHEN NULLIF(v_item->>'NextDate3','') IS NOT NULL THEN (v_item->>'NextDate3')::date END;
      v_nd4:=CASE WHEN NULLIF(v_item->>'NextDate4','') IS NOT NULL THEN (v_item->>'NextDate4')::date END;
      v_nd5:=CASE WHEN NULLIF(v_item->>'NextDate5','') IS NOT NULL THEN (v_item->>'NextDate5')::date END;
      v_nd6:=CASE WHEN NULLIF(v_item->>'NextDate6','') IS NOT NULL THEN (v_item->>'NextDate6')::date END;

      -- Guard para PV Gold: apenas datas > CURRENT_DATE chegam ao Gold
      v_gnd1 := CASE WHEN v_nd1 > CURRENT_DATE THEN v_nd1 ELSE NULL END;
      v_gnq1 := CASE WHEN v_gnd1 IS NOT NULL   THEN v_nq1 ELSE NULL END;
      v_gnd2 := CASE WHEN v_nd2 > CURRENT_DATE THEN v_nd2 ELSE NULL END;
      v_gnq2 := CASE WHEN v_gnd2 IS NOT NULL   THEN v_nq2 ELSE NULL END;
      v_gnd3 := CASE WHEN v_nd3 > CURRENT_DATE THEN v_nd3 ELSE NULL END;
      v_gnq3 := CASE WHEN v_gnd3 IS NOT NULL   THEN v_nq3 ELSE NULL END;

      -- VSS: raw (sem guard — auditável)
      UPDATE public.variant_supplier_sources
      SET quantity=v_qty, stock_main_warehouse=v_qty,
          next_quantity_1=v_nq1,next_date_1=v_nd1,next_quantity_2=v_nq2,next_date_2=v_nd2,
          next_quantity_3=v_nq3,next_date_3=v_nd3,next_quantity_4=v_nq4,next_date_4=v_nd4,
          next_quantity_5=v_nq5,next_date_5=v_nd5,next_quantity_6=v_nq6,next_date_6=v_nd6,
          source='hot_path_stock', last_synced_at=now(), updated_at=now()
      WHERE variant_id=v_vid AND supplier_id=v_sid;
      GET DIAGNOSTICS v_vss_rows = ROW_COUNT;

      -- PV Gold: com guard (só futuras)
      UPDATE public.product_variants
      SET stock_quantity  = v_qty,
          next_quantity_1 = v_gnq1, next_date_1 = v_gnd1,
          next_quantity_2 = v_gnq2, next_date_2 = v_gnd2,
          next_quantity_3 = v_gnq3, next_date_3 = v_gnd3,
          last_sync_at    = now()
      WHERE id = v_vid;

      v_updated := v_updated + 1;
    EXCEPTION WHEN OTHERS THEN
      v_errors := v_errors + 1;
      IF jsonb_array_length(v_errs)<15 THEN
        v_errs := v_errs || jsonb_build_object('sku',v_sku,'err',SQLERRM,'state',SQLSTATE);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'feed','hot_path_stock','supplier','STRICKER',
    'updated',v_updated,'skipped',v_skipped,'errors',v_errors,'error_samples',v_errs,
    'guard_pv','datas_passadas_NAO_chegam_ao_gold',
    'fix_b04','next_date_1..3_com_guard_CURRENT_DATE', 'updated_at',now()
  );
END;
$function$
;

-- fn_spot_enqueue_new_videos()
-- md5(pg_get_functiondef) em producao: f03eb7409920333fb945ebded6a0d54c
CREATE OR REPLACE FUNCTION public.fn_spot_enqueue_new_videos()
 RETURNS TABLE(enfileirados integer, ja_existentes integer, sem_video integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enfileirados  INT := 0;
  v_existentes    INT := 0;
  v_sem_video     INT := 0;
  v_yt_id         TEXT;
  rec             RECORD;
BEGIN
  FOR rec IN
    SELECT DISTINCT ON (
      COALESCE(
        extract_youtube_id(spr.raw_data->>'VideoLink'),
        (regexp_match(spr.raw_data->>'VideoLink', '/shorts/([A-Za-z0-9_-]{11})'))[1]
      )
    )
      p.supplier_reference                                             AS ref,
      spr.raw_data->>'VideoLink'                                       AS video_url,
      COALESCE(
        extract_youtube_id(spr.raw_data->>'VideoLink'),
        (regexp_match(spr.raw_data->>'VideoLink', '/shorts/([A-Za-z0-9_-]{11})'))[1]
      )                                                                AS youtube_id
    FROM supplier_products_raw spr
    JOIN products p ON spr.product_id = p.id
    WHERE p.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
      AND spr.raw_data->>'VideoLink' IS NOT NULL
      AND spr.raw_data->>'VideoLink' != ''
    ORDER BY COALESCE(
      extract_youtube_id(spr.raw_data->>'VideoLink'),
      (regexp_match(spr.raw_data->>'VideoLink', '/shorts/([A-Za-z0-9_-]{11})'))[1]
    )
  LOOP
    IF rec.youtube_id IS NULL THEN
      v_sem_video := v_sem_video + 1;
      CONTINUE;
    END IF;

    -- Verifica se já existe na fila
    IF EXISTS (
      SELECT 1 FROM video_import_queue
      WHERE youtube_id = rec.youtube_id
        AND source_supplier = 'SPOT'
    ) THEN
      v_existentes := v_existentes + 1;
      CONTINUE;
    END IF;

    -- Enfileira como pending
    INSERT INTO video_import_queue (
      youtube_id,
      youtube_url,
      source_supplier,
      product_references,
      status
    )
    SELECT
      rec.youtube_id,
      rec.video_url,
      'SPOT',
      ARRAY_AGG(DISTINCT p2.supplier_reference),
      'pending'
    FROM supplier_products_raw spr2
    JOIN products p2 ON spr2.product_id = p2.id
    WHERE p2.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
      AND COALESCE(
        extract_youtube_id(spr2.raw_data->>'VideoLink'),
        (regexp_match(spr2.raw_data->>'VideoLink', '/shorts/([A-Za-z0-9_-]{11})'))[1]
      ) = rec.youtube_id;

    v_enfileirados := v_enfileirados + 1;
  END LOOP;

  RETURN QUERY SELECT v_enfileirados, v_existentes, v_sem_video;
END;
$function$
;

-- fn_spot_enqueue_vimeo_eu(jsonb)
-- md5(pg_get_functiondef) em producao: a9de70e62f5fde2f9e0c3a1e380a7cb4
CREATE OR REPLACE FUNCTION public.fn_spot_enqueue_vimeo_eu(p_items jsonb)
 RETURNS TABLE(enfileirados integer, ja_existentes integer, ref_nao_encontrado integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enq   int := 0;
  v_dup   int := 0;
  v_miss  int := 0;
  v_item  jsonb;
  v_vid   text;
  v_ref   text;
  v_url   text;
  v_refs  text[];
  v_enqueued_refs text[] := '{}';  -- rastrear refs já enfileiradas neste batch
BEGIN
  FOR v_item IN SELECT jsonb_array_elements(p_items) LOOP
    v_vid := v_item->>'vimeo_id';
    v_ref := v_item->>'ref';
    v_url := 'https://vimeo.com/' || v_vid;

    -- Produto existe ativo?
    SELECT ARRAY_AGG(DISTINCT p.supplier_reference) INTO v_refs
    FROM products p
    WHERE p.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
      AND p.supplier_reference = v_ref
      AND p.is_active = true;

    IF v_refs IS NULL OR array_length(v_refs, 1) = 0 THEN
      v_miss := v_miss + 1; CONTINUE;
    END IF;

    -- Já na fila (por vimeo_id)?
    IF EXISTS (SELECT 1 FROM video_import_queue
               WHERE youtube_id = v_vid AND source_supplier = 'SPOT') THEN
      v_dup := v_dup + 1; CONTINUE;
    END IF;

    -- Produto já tem vídeo pronto no Gold? → skip_has_video
    IF EXISTS (
      SELECT 1 FROM products p JOIN product_videos pv ON pv.product_id = p.id
      WHERE p.supplier_reference = v_ref
        AND p.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
        AND pv.is_active = true AND pv.cloudflare_status = 'ready'
    ) THEN
      INSERT INTO video_import_queue
        (youtube_id, youtube_url, source_supplier, product_references, status)
      VALUES (v_vid, v_url, 'SPOT', v_refs, 'skip_has_video')
      ON CONFLICT DO NOTHING;
      v_dup := v_dup + 1; CONTINUE;
    END IF;

    -- FIX: Mesmo produto já foi enfileirado NESTE batch? → skip_has_video
    IF v_ref = ANY(v_enqueued_refs) THEN
      INSERT INTO video_import_queue
        (youtube_id, youtube_url, source_supplier, product_references, status)
      VALUES (v_vid, v_url, 'SPOT', v_refs, 'skip_has_video')
      ON CONFLICT DO NOTHING;
      v_dup := v_dup + 1; CONTINUE;
    END IF;

    -- Enfileira como pending
    INSERT INTO video_import_queue
      (youtube_id, youtube_url, source_supplier, product_references, status)
    VALUES (v_vid, v_url, 'SPOT', v_refs, 'pending')
    ON CONFLICT DO NOTHING;

    v_enqueued_refs := v_enqueued_refs || v_ref;
    v_enq := v_enq + 1;
  END LOOP;

  RETURN QUERY SELECT v_enq, v_dup, v_miss;
END;
$function$
;

-- fn_spot_enrich_image_colors()
-- md5(pg_get_functiondef) em producao: 833a6ee706d7784fa407e3b0a15d24a8
CREATE OR REPLACE FUNCTION public.fn_spot_enrich_image_colors()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated int := 0;
  v_skipped int := 0;
BEGIN
  -- Atualizar color_id e variant_id para imagens onde a cor está no filename
  -- Tipos: main, gallery, logo (set/ambient/box/pouch são de produto, sem cor)
  WITH updates AS (
    SELECT
      pi.id as img_id,
      pv.id as variant_id,
      pv.color_id
    FROM product_images pi
    JOIN products p ON p.id = pi.product_id
    JOIN suppliers s ON s.id = p.supplier_id
    JOIN product_variants pv ON pv.product_id = pi.product_id
      AND pv.color_code = substring(pi.filename FROM '^\d+_(\d+)')
    WHERE s.code = 'STRICKER'
      AND pi.color_id IS NULL
      AND pi.image_type IN ('main','gallery','logo')
      AND substring(pi.filename FROM '^\d+_(\d+)') IS NOT NULL
  )
  UPDATE product_images pi
  SET 
    color_id   = u.color_id,
    variant_id = u.variant_id,
    updated_at = now()
  FROM updates u
  WHERE pi.id = u.img_id
    AND u.color_id IS NOT NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- Contar os que ficaram sem correspondência
  SELECT COUNT(*) INTO v_skipped
  FROM product_images pi
  JOIN products p ON p.id=pi.product_id
  JOIN suppliers s ON s.id=p.supplier_id
  WHERE s.code='STRICKER'
    AND pi.image_type IN ('main','gallery','logo')
    AND pi.color_id IS NULL;

  RETURN jsonb_build_object(
    'updated', v_updated,
    'still_without_color', v_skipped,
    'ran_at', now()
  );
END;
$function$
;

-- fn_spot_eu_diff_get_refs(integer,integer)
-- md5(pg_get_functiondef) em producao: 274d090726d7c35e6df2894c08bb52e2
CREATE OR REPLACE FUNCTION public.fn_spot_eu_diff_get_refs(p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(ref text, all_images text, main_image text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (raw_data->>'ProdReference')
    raw_data->>'ProdReference'  AS ref,
    raw_data->>'AllImageList'   AS all_images,
    raw_data->>'MainImage'      AS main_image
  FROM supplier_products_raw
  WHERE supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
    AND LEFT(raw_data->>'ProdReference', 2) IN ('91','92','93','94','95','97','98','99')
    AND raw_data->>'IsStockOut' = 'false'
  ORDER BY raw_data->>'ProdReference'
  LIMIT p_limit OFFSET p_offset;
$function$
;

-- fn_spot_gold_enrich(uuid,text)
-- md5(pg_get_functiondef) em producao: 12a90adace45275c2c15576d1c04741a
CREATE OR REPLACE FUNCTION public.fn_spot_gold_enrich(p_supplier_id uuid, p_parent_ref text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE v_tax int; v_cat int; v_seo int; v_extra int;
BEGIN
  PERFORM set_config('app.bulk_import_mode','true', true);

  UPDATE public.products p
  SET supplier_type=pp.supplier_type, supplier_type_code=pp.supplier_type_code,
      supplier_subtype=pp.supplier_subtype, supplier_subtype_code=pp.supplier_subtype_code,
      supplier_categories=pp.supplier_categories
  FROM public.produtos_padronizacao pp
  WHERE pp.product_id=p.id AND pp.supplier_id=p_supplier_id
    AND (p_parent_ref IS NULL OR pp.supplier_reference=p_parent_ref);
  GET DIAGNOSTICS v_tax = ROW_COUNT;

  UPDATE public.products p
  SET category_id = m.category_id
  FROM public.produtos_padronizacao pp
  JOIN public.supplier_subtype_category_map m
    ON m.supplier_id = pp.supplier_id
   AND lower(unaccent(m.subtype_desc)) = lower(unaccent(pp.supplier_subtype))
  WHERE pp.product_id=p.id AND pp.supplier_id=p_supplier_id
    AND p.category_id IS NULL AND m.category_id IS NOT NULL
    AND (p_parent_ref IS NULL OR pp.supplier_reference=p_parent_ref);
  GET DIAGNOSTICS v_cat = ROW_COUNT;

  UPDATE public.products p
  SET ai_title        = COALESCE(p.ai_title, nullif(pp.supplier_seo_name,'')),
      ai_description  = COALESCE(p.ai_description, nullif(pp.supplier_seo_short_description,'')),
      og_description  = COALESCE(p.og_description, nullif(pp.supplier_seo_short_description,'')),
      meta_description= COALESCE(p.meta_description,
                          CASE WHEN char_length(nullif(pp.supplier_seo_short_description,'')) BETWEEN 50 AND 170
                               THEN pp.supplier_seo_short_description END)
  FROM public.produtos_padronizacao pp
  WHERE pp.product_id=p.id AND pp.supplier_id=p_supplier_id
    AND (p_parent_ref IS NULL OR pp.supplier_reference=p_parent_ref)
    AND (pp.supplier_seo_name IS NOT NULL OR pp.supplier_seo_short_description IS NOT NULL);
  GET DIAGNOSTICS v_seo = ROW_COUNT;

  UPDATE public.products p
  SET certificates        = COALESCE(pp.certificates, p.certificates),
      certificate_files   = COALESCE(pp.certificate_files, p.certificate_files),
      related_references  = COALESCE(pp.related_references, p.related_references),
      is_seasonal         = COALESCE(pp.is_seasonal, p.is_seasonal),
      pvc_free            = COALESCE(pp.pvc_free, p.pvc_free),
      is_stockout         = COALESCE(pp.is_stockout, p.is_stockout),
      is_new              = COALESCE(pp.is_new, p.is_new),
      is_textil           = COALESCE(pp.is_textil, p.is_textil),
      is_online_exclusive = COALESCE(pp.is_online_exclusive, p.is_online_exclusive),
      has_colors          = COALESCE(pp.has_colors, p.has_colors),
      has_sizes           = COALESCE(pp.has_sizes, p.has_sizes)
  FROM public.produtos_padronizacao pp
  WHERE pp.product_id=p.id AND pp.supplier_id=p_supplier_id
    AND (p_parent_ref IS NULL OR pp.supplier_reference=p_parent_ref);
  GET DIAGNOSTICS v_extra = ROW_COUNT;

  RETURN jsonb_build_object('taxonomia_gold',v_tax,'categorias_por_subtype',v_cat,'seo_atualizados',v_seo,'extras_atualizados',v_extra);
END $function$
;

-- fn_spot_link_video(uuid,text,text,text,text,text,integer)
-- md5(pg_get_functiondef) em producao: 3baaf8606c636b92b8dad326a7361e0f
CREATE OR REPLACE FUNCTION public.fn_spot_link_video(p_queue_id uuid, p_youtube_id text, p_cf_stream_uid text, p_url_hls text, p_url_thumbnail text, p_url_embed text, p_duration_seconds integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- FIXED 2026-06-14: accountHash correto (era cd0f4eee...)
  v_cf_sub   CONSTANT text := 'customer-ksi0mrlcw6rwzezz';
  v_hls      text;
  v_thumb    text;
  v_embed    text;
  v_linked   int := 0;
  v_ref      text;
  v_prod_id  uuid;
  v_pv_id    uuid;
  v_queue    record;
  v_exists   boolean;
BEGIN
  -- Valida queue_id
  SELECT EXISTS(SELECT 1 FROM video_import_queue WHERE id = p_queue_id) INTO v_exists;
  IF NOT v_exists THEN
    RETURN jsonb_build_object('ok', false, 'error', 'queue_id not found: ' || p_queue_id::text);
  END IF;

  SELECT * INTO v_queue FROM video_import_queue WHERE id = p_queue_id;

  v_hls   := COALESCE(p_url_hls,
    'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/manifest/video.m3u8');
  v_thumb := COALESCE(p_url_thumbnail,
    'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/thumbnails/thumbnail.jpg');
  v_embed := COALESCE(p_url_embed,
    'https://iframe.cloudflarestream.com/' || p_cf_stream_uid);

  -- 1. Para cada ref do produto na fila: upsert product_videos + atualiza products.videos
  FOREACH v_ref IN ARRAY v_queue.product_references LOOP
    SELECT id INTO v_prod_id
    FROM products
    WHERE supplier_reference = v_ref
      AND supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
    LIMIT 1;

    CONTINUE WHEN v_prod_id IS NULL;

    -- Upsert: produto + cf_uid é chave única
    INSERT INTO product_videos (
      product_id, cloudflare_video_id, source_youtube_id, source_supplier,
      url_stream, url_hls, url_thumbnail, url_original,
      duration_seconds, cloudflare_status, video_type,
      is_primary, is_active, organization_id
    ) VALUES (
      v_prod_id, p_cf_stream_uid, p_youtube_id, 'SPOT',
      v_embed, v_hls, v_thumb, v_queue.youtube_url,
      p_duration_seconds, 'ready', 'product_video',
      true, true, '5db5aee1-064b-4ef4-9193-345dcd8274ea'
    )
    ON CONFLICT (product_id, cloudflare_video_id) DO UPDATE SET
      url_stream        = EXCLUDED.url_stream,
      url_hls           = EXCLUDED.url_hls,
      url_thumbnail     = EXCLUDED.url_thumbnail,
      cloudflare_status = 'ready',
      duration_seconds  = COALESCE(p_duration_seconds, product_videos.duration_seconds),
      updated_at        = now()
    RETURNING id INTO v_pv_id;

    -- 2. Atualizar products.videos JSONB cache
    UPDATE products p
    SET videos = (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id',         pv2.id::text,
          'youtube_id', pv2.source_youtube_id,
          'cf_uid',     pv2.cloudflare_video_id,
          'embed_url',  pv2.url_stream,
          'hls_url',    pv2.url_hls,
          'thumbnail',  pv2.url_thumbnail,
          'watch_url',  pv2.url_original,
          'is_primary', pv2.is_primary,
          'plataforma', 'cloudflare_stream',
          'duration_s', pv2.duration_seconds
        )
        ORDER BY pv2.is_primary DESC NULLS LAST, pv2.created_at ASC
      )
      FROM product_videos pv2
      WHERE pv2.product_id = v_prod_id
        AND pv2.is_active = true
        AND pv2.cloudflare_status = 'ready'
        AND pv2.source_supplier = 'SPOT'
    ),
    updated_at = now()
    WHERE p.id = v_prod_id;

    v_linked := v_linked + 1;
  END LOOP;

  -- 3. Atualizar video_import_queue
  UPDATE video_import_queue
  SET
    cloudflare_video_id         = p_cf_stream_uid,
    cloudflare_hls              = v_hls,
    cloudflare_thumbnail        = v_thumb,
    cloudflare_embed            = v_embed,
    cloudflare_duration_seconds = p_duration_seconds,
    status                      = 'linked',
    completed_at                = now()
  WHERE id = p_queue_id;

  RETURN jsonb_build_object(
    'ok',             true,
    'youtube_id',     p_youtube_id,
    'cf_stream_uid',  p_cf_stream_uid,
    'videos_updated', v_linked
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$function$
;

-- fn_spot_relink_family_images()
-- md5(pg_get_functiondef) em producao: 460c867689ef1d6b4b81275ba6d7e61c
CREATE OR REPLACE FUNCTION public.fn_spot_relink_family_images()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_relinked integer := 0;
BEGIN
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  WITH candidatos AS (
    SELECT p.id,
      'spot-' || REPLACE(LOWER(SPLIT_PART(SPLIT_PART(p.primary_image_url,'/produtos/',2),'.',1)), '-', '_') AS cf_id
    FROM products p
    WHERE p.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
      AND p.is_active = true
      AND p.primary_image_url IS NOT NULL
      AND p.primary_image_url NOT LIKE '%imagedelivery%'
      AND p.primary_image_url LIKE '%spotgifts.com.br%'
  ),
  validos AS (
    SELECT c.id, c.cf_id
    FROM candidatos c
    WHERE EXISTS (SELECT 1 FROM product_images pi 
                  WHERE pi.cloudflare_image_id = c.cf_id AND pi.is_active = true)
  ),
  updated AS (
    UPDATE products p
    SET primary_image_url = 'https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/' || v.cf_id || '/public',
        og_image_url      = 'https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/' || v.cf_id || '/public',
        locked_fields = (SELECT ARRAY(SELECT DISTINCT unnest(COALESCE(p.locked_fields,'{}') || ARRAY['primary_image_url']))),
        updated_at = NOW()
    FROM validos v
    WHERE p.id = v.id
    RETURNING p.id
  )
  SELECT COUNT(*) INTO v_relinked FROM updated;

  RETURN jsonb_build_object('relinked', v_relinked, 'ts', now());
END;
$function$
;

-- fn_spot_silver_enrich(uuid,text)
-- md5(pg_get_functiondef) em producao: 589f28c88d65e87a18ef804395976051
CREATE OR REPLACE FUNCTION public.fn_spot_silver_enrich(p_supplier_id uuid, p_parent_ref text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE v_n integer;
BEGIN
  UPDATE public.produtos_padronizacao pp
  SET supplier_type = COALESCE(
        (SELECT m.canonical_type FROM public.spot_typecode_map m 
         WHERE m.legacy_code = nullif(btrim(spr.raw_data->>'TypeCode'),'')),
        nullif(btrim(spr.raw_data->>'Type'),'')
      ),
      supplier_type_code = COALESCE(
        (SELECT m.canonical_code FROM public.spot_typecode_map m 
         WHERE m.legacy_code = nullif(btrim(spr.raw_data->>'TypeCode'),'')),
        nullif(btrim(spr.raw_data->>'TypeCode'),'')
      ),
      supplier_subtype      = nullif(btrim(spr.raw_data->>'SubType'),''),
      supplier_subtype_code = nullif(btrim(spr.raw_data->>'SubTypeCode'),''),
      -- DISTINCT elimina duplicatas de CSV (ex: "Stockout,Stockout,SPOT")
      supplier_categories   = (SELECT to_jsonb(array_agg(DISTINCT btrim(e))) 
                               FROM unnest(string_to_array(spr.raw_data->>'Catalogs', ',')) e 
                               WHERE btrim(e) <> ''),
      supplier_seo_name              = public.fn_fix_mojibake(nullif(btrim(spr.raw_data->>'SEOName'),'')),
      supplier_seo_short_description = public.fn_fix_mojibake(nullif(btrim(spr.raw_data->>'SEOShortDescription'),'')),
      certificates       = (SELECT to_jsonb(array_agg(btrim(e))) FROM unnest(string_to_array(spr.raw_data->>'Certificates', ',')) e WHERE btrim(e) <> ''),
      certificate_files  = (SELECT to_jsonb(array_agg(btrim(e))) FROM unnest(string_to_array(spr.raw_data->>'CertificateFiles', ',')) e WHERE btrim(e) <> ''),
      related_references = (SELECT to_jsonb(array_agg(btrim(e))) FROM unnest(string_to_array(spr.raw_data->>'RelatedReferences', ',')) e WHERE btrim(e) <> ''),
      is_seasonal         = public.fn_safe_bool(spr.raw_data->>'IsSeasonal'),
      pvc_free            = public.fn_safe_bool(spr.raw_data->>'PvcFree'),
      is_stockout         = public.fn_safe_bool(spr.raw_data->>'IsStockOut'),
      is_new              = public.fn_safe_bool(spr.raw_data->>'NewProduct'),
      is_textil           = public.fn_safe_bool(spr.raw_data->>'IsTextil'),
      is_online_exclusive = public.fn_safe_bool(spr.raw_data->>'OnlineExclusive'),
      has_colors          = public.fn_safe_bool(spr.raw_data->>'HasColors'),
      has_sizes           = public.fn_safe_bool(spr.raw_data->>'HasSizes'),
      name               = public.fn_fix_mojibake(pp.name),
      short_description  = public.fn_fix_mojibake(pp.short_description),
      description        = public.fn_fix_mojibake(pp.description),
      combined_sizes     = public.fn_fix_mojibake(pp.combined_sizes),
      dimensions_display = public.fn_fix_mojibake(pp.dimensions_display),
      updated_at = now()
  FROM public.supplier_products_raw spr
  WHERE pp.raw_id = spr.id
    AND pp.supplier_id = p_supplier_id
    AND (p_parent_ref IS NULL OR pp.supplier_reference = p_parent_ref);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $function$
;

-- fn_standardize_raw(uuid,text)
-- md5(pg_get_functiondef) em producao: 39b338cf13661ef125777d785f0cfb88
CREATE OR REPLACE FUNCTION public.fn_standardize_raw(p_raw_id uuid, p_override_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r          public.supplier_products_raw%ROWTYPE;
  m          RECORD;
  v_val      text; v_tx text; v_path text;
  v_assigns  jsonb := '{}'::jsonb;
  v_errs     jsonb := '[]'::jsonb;
  v_ncm text; v_ncm_raw text;
  v_pad_id uuid; v_ref text;
  v_status public.produtos_padronizacao_status;
  v_final_name text;
  v_money numeric;
  v_cols text[] := ARRAY[
    'name','description','short_description','cost_price','suggested_price','stock_quantity',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg',
    'box_volume_cm3','box_quantity','box_inner_quantity','brand','packing_type','repacking_type',
    'capacities','capacity_ml','min_quantity','ipi_rate','engraving_type','is_active',
    'product_type','origin_country','combined_sizes','box_image',
    'is_textil','is_stockout','is_online_exclusive','is_new','pvc_free','is_seasonal','has_colors','has_sizes',
    'allows_personalization','tags','materials','meta_keywords'
  ];
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'raw_nao_encontrado'); END IF;
  v_ref := COALESCE(NULLIF(TRIM(p_override_reference),''), r.supplier_reference);

  FOR m IN
    SELECT source_field, source_path, target_field, transform_type, transform_config, source_unit, target_unit
    FROM public.supplier_field_mappings
    WHERE supplier_id=r.supplier_id AND target_table='products' AND is_active=TRUE AND target_field=ANY(v_cols)
    ORDER BY priority NULLS LAST
  LOOP
    BEGIN
      IF m.source_path IS NOT NULL AND m.source_path <> '' THEN
        v_path := regexp_replace(m.source_path, E'^\\$\\.?', '');
        v_val  := r.raw_data #>> string_to_array(v_path, '.');
      ELSE
        v_val := r.raw_data ->> m.source_field;
      END IF;

      IF v_val IS NULL THEN CONTINUE; END IF;

      v_tx := public.fn_apply_transform(
        v_val, m.transform_type, m.transform_config,
        m.source_unit, m.target_unit,
        r.supplier_id
      );

      v_assigns := v_assigns || jsonb_build_object(m.target_field, v_tx);
    EXCEPTION WHEN OTHERS THEN
      v_errs := v_errs || jsonb_build_object('field', m.target_field, 'error', SQLERRM);
    END;
  END LOOP;

  -- FALLBACK genérico de name (2026-06-11)
  IF NULLIF(TRIM(v_assigns->>'name'),'') IS NULL THEN
    v_val := COALESCE(
      NULLIF(TRIM(r.raw_data->>'nome'),''),
      NULLIF(TRIM(r.raw_data->>'Nome'),''),
      NULLIF(TRIM(r.raw_data->>'name'),''),
      NULLIF(TRIM(r.raw_data->>'Name'),''),
      NULLIF(TRIM(r.raw_data->>'titulo'),''),
      NULLIF(TRIM(r.raw_data->>'Titulo'),''));
    IF v_val IS NOT NULL THEN
      v_assigns := v_assigns || jsonb_build_object('name', v_val);
    END IF;
  END IF;

  -- CLAMP money (2026-06-11): fora de (0, 99999999.99] não entra na Silver
  FOREACH v_val IN ARRAY ARRAY['cost_price','suggested_price'] LOOP
    IF v_assigns ? v_val THEN
      v_money := public.fn_safe_num(v_assigns->>v_val);
      IF v_money IS NOT NULL AND (v_money < 0 OR v_money > 99999999.99) THEN
        v_assigns := v_assigns - v_val;
        v_errs := v_errs || jsonb_build_object('field', v_val, 'error',
          'valor_fora_do_dominio: '||v_money::text);
      END IF;
    END IF;
  END LOOP;

  -- NCM: normaliza; inválido é removido
  v_ncm_raw := COALESCE(v_assigns->>'ncm_code', r.raw_data->>'Ncm', r.raw_data->>'ncm');
  IF v_ncm_raw IS NOT NULL THEN
    v_ncm := public.fn_normalize_ncm(v_ncm_raw);
    IF v_ncm IS NOT NULL THEN
      v_assigns := v_assigns || jsonb_build_object('ncm_code', v_ncm);
    ELSE
      v_assigns := v_assigns - 'ncm_code';
    END IF;
  END IF;

  SELECT id INTO v_pad_id FROM public.produtos_padronizacao
  WHERE supplier_id = r.supplier_id AND supplier_reference = v_ref;

  IF v_pad_id IS NULL THEN
    INSERT INTO public.produtos_padronizacao
      (supplier_id, supplier_reference, raw_id, status)
    VALUES (r.supplier_id, v_ref, r.id, 'pending')
    RETURNING id INTO v_pad_id;
  END IF;

  -- BRAND PERMANENTE
  v_assigns := v_assigns || jsonb_build_object(
    'brand', public.fn_brand_from_supplier(r.supplier_id)
  );

  -- Clamp: stock negativo → 0
  IF (v_assigns->>'stock_quantity') IS NOT NULL
    AND public.fn_safe_num(v_assigns->>'stock_quantity') IS NOT NULL
    AND public.fn_safe_num(v_assigns->>'stock_quantity') < 0 THEN
    v_assigns := v_assigns || jsonb_build_object('stock_quantity', 0);
  END IF;

  UPDATE public.produtos_padronizacao
  SET
    name               = COALESCE(public.fn_normalize_product_name(v_assigns->>'name'), name),
    description        = COALESCE((v_assigns->>'description')::text,                                   description),
    short_description  = COALESCE((v_assigns->>'short_description')::text,                             short_description),
    cost_price         = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'cost_price'),      0),        cost_price),
    suggested_price    = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'suggested_price'), 0),        suggested_price),
    stock_quantity     = COALESCE(public.fn_safe_int(v_assigns->>'stock_quantity'),                     stock_quantity),
    primary_image_url  = COALESCE((v_assigns->>'primary_image_url')::text,                             primary_image_url),
    images             = COALESCE(public.fn_safe_jsonb_arr(v_assigns->>'images'),                       images),
    ncm_code           = COALESCE((v_assigns->>'ncm_code')::text,                                      ncm_code),
    weight_g           = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'weight_g'),  0),              weight_g),
    height_cm          = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'height_cm'), 0),              height_cm),
    width_cm           = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'width_cm'),  0),              width_cm),
    length_cm          = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'length_cm'), 0),              length_cm),
    dimensions_display = COALESCE((v_assigns->>'dimensions_display')::text,                            dimensions_display),
    box_length_cm      = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_length_cm'), 0),          box_length_cm),
    box_width_cm       = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_width_cm'),  0),          box_width_cm),
    box_height_cm      = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_height_cm'), 0),          box_height_cm),
    box_weight_kg      = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_weight_kg'), 0),          box_weight_kg),
    box_volume_cm3     = COALESCE(NULLIF(public.fn_safe_num(v_assigns->>'box_volume_cm3'),0),          box_volume_cm3),
    box_quantity       = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'box_quantity'), 0),           box_quantity),
    box_inner_quantity = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'box_inner_quantity'), 0),     box_inner_quantity),
    brand              = COALESCE((v_assigns->>'brand')::text,                                          brand),
    packing_type       = COALESCE((v_assigns->>'packing_type')::text,                                   packing_type),
    repacking_type     = COALESCE((v_assigns->>'repacking_type')::text,                                 repacking_type),
    capacities         = COALESCE((v_assigns->>'capacities')::text,                                     capacities),
    capacity_ml        = COALESCE(NULLIF(public.fn_safe_int(v_assigns->>'capacity_ml'), 0),            capacity_ml),
    min_quantity       = COALESCE(public.fn_safe_int(v_assigns->>'min_quantity'),                       min_quantity),
    ipi_rate           = COALESCE(public.fn_safe_num(v_assigns->>'ipi_rate'),                           ipi_rate),
    engraving_type     = COALESCE((v_assigns->>'engraving_type')::text,                                 engraving_type),
    is_active          = COALESCE(public.fn_safe_bool(v_assigns->>'is_active'),                         is_active),
    product_type       = COALESCE((v_assigns->>'product_type')::text,                                   product_type),
    origin_country     = COALESCE((v_assigns->>'origin_country')::text,                                 origin_country),
    combined_sizes     = COALESCE((v_assigns->>'combined_sizes')::text,                                 combined_sizes),
    box_image          = COALESCE((v_assigns->>'box_image')::text,                                      box_image),
    is_textil              = COALESCE(public.fn_safe_bool(v_assigns->>'is_textil'),              is_textil),
    is_stockout            = COALESCE(public.fn_safe_bool(v_assigns->>'is_stockout'),            is_stockout),
    is_online_exclusive    = COALESCE(public.fn_safe_bool(v_assigns->>'is_online_exclusive'),    is_online_exclusive),
    is_new                 = COALESCE(public.fn_safe_bool(v_assigns->>'is_new'),                 is_new),
    has_colors             = COALESCE(public.fn_safe_bool(v_assigns->>'has_colors'),             has_colors),
    has_sizes              = COALESCE(public.fn_safe_bool(v_assigns->>'has_sizes'),              has_sizes),
    allows_personalization = COALESCE(public.fn_safe_bool(v_assigns->>'allows_personalization'), allows_personalization),
    tags               = COALESCE(public.fn_safe_jsonb_arr(v_assigns->>'tags'),                         tags),
    materials          = COALESCE(public.fn_safe_jsonb_arr(v_assigns->>'materials'),                    materials),
    meta_keywords      = COALESCE(public.fn_safe_text_arr(v_assigns->>'meta_keywords'),                 meta_keywords),
    raw_id             = r.id,
    updated_at         = now()
  WHERE id = v_pad_id
  RETURNING name INTO v_final_name;

  -- STATUS EXPLÍCITO (2026-06-11): name ⇒ standardized; sem name ⇒ rejected.
  IF v_final_name IS NOT NULL AND TRIM(v_final_name) <> '' THEN
    v_status := 'standardized';
  ELSE
    v_status := 'rejected';
    v_errs := v_errs || jsonb_build_object('field','name','error',
      'name_ausente: nenhum mapping/fallback produziu nome');
  END IF;

  UPDATE public.produtos_padronizacao
  SET status            = v_status,
      standardized_at   = CASE WHEN v_status='standardized' THEN now() ELSE standardized_at END,
      validation_errors = CASE WHEN jsonb_array_length(v_errs) > 0 THEN v_errs ELSE NULL END
  WHERE id = v_pad_id;

  PERFORM public.fn_enrich_padronizacao(v_pad_id);

  RETURN jsonb_build_object(
    'success', v_status = 'standardized', 'pad_id', v_pad_id,
    'status', v_status, 'fields_set', v_assigns,
    'errors', v_errs
  );
END;
$function$
;

-- fn_standardize_supplier(uuid,integer)
-- md5(pg_get_functiondef) em producao: 2d9ab29ae8a670c9d57814a62fab7dea
CREATE OR REPLACE FUNCTION public.fn_standardize_supplier(p_supplier_id uuid, p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_raw         RECORD;
  v_par         RECORD;
  v_vres        jsonb;
  v_pres        jsonb;
  v_variants    integer := 0;
  v_parents     integer := 0;
  v_erros       integer := 0;
  v_err_amostra jsonb   := '[]'::jsonb;
  v_touched     text[]  := ARRAY[]::text[];
  v_t0          timestamptz := clock_timestamp();
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior';
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtext('fn_standardize_supplier:'||p_supplier_id::text)::bigint) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado',
                              'supplier_id', p_supplier_id);
  END IF;

  PERFORM set_config('app.write_source', 'pipeline', true);

  FOR v_raw IN
      SELECT id, supplier_reference
      FROM public.supplier_products_raw
      WHERE supplier_id = p_supplier_id
        AND status = 'pending'
      ORDER BY imported_at NULLS LAST
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      v_vres := public.fn_standardize_variant(v_raw.id);
      IF NOT COALESCE((v_vres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'variante_falhou:%', COALESCE(v_vres->>'error', 'desconhecido');
      END IF;
      v_variants := v_variants + 1;
      v_touched  := array_append(v_touched, COALESCE(v_vres->>'parent', ''));
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('raw_id', v_raw.id, 'stage', 'variant', 'erro', SQLERRM);
      END IF;
      BEGIN
        UPDATE public.supplier_products_raw r
           SET process_errors = jsonb_build_object(
                 'stage','standardize','erro', SQLERRM, 'at', now())
         WHERE r.id = v_raw.id AND r.status IN ('pending','failed');
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END;
  END LOOP;

  FOR v_par IN
      SELECT DISTINCT parent_reference
      FROM public.produtos_padronizacao_variantes
      WHERE supplier_id = p_supplier_id
        AND parent_reference = ANY(v_touched)
        AND NULLIF(parent_reference, '') IS NOT NULL
  LOOP
    BEGIN
      v_pres := public.fn_standardize_parent(p_supplier_id, v_par.parent_reference);
      IF NOT COALESCE((v_pres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'pai_falhou_status_%: %', COALESCE(v_pres->>'status','?'),
          COALESCE(v_pres->>'error', v_pres->'errors'->0->>'error', 'sem_detalhe');
      END IF;
      v_parents := v_parents + 1;
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('parent', v_par.parent_reference, 'stage', 'parent', 'erro', SQLERRM);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true, 'supplier_id', p_supplier_id,
    'variantes_padronizadas', v_variants,
    'pais_padronizados', v_parents,
    'erros', v_erros, 'amostra_erros', v_err_amostra,
    'segundos', round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 1));
END $function$
;

-- fn_standardize_variant(uuid)
-- md5(pg_get_functiondef) em producao: 1ab6c8325147ed9b7ce5163e0d3ccf77
CREATE OR REPLACE FUNCTION public.fn_standardize_variant(p_raw_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r             public.supplier_products_raw%ROWTYPE;
  v_parent      text; v_code text; v_apiid text; v_cname text; v_chex text;
  v_col         RECORD;
  v_sku         text; v_supplier_sku text; v_stock integer; v_cost numeric; v_var_id uuid;
  v_fname       text; v_fcode text; v_fhex text; v_canonical_id uuid;
  v_cp1 numeric; v_cp2 numeric; v_cp3 numeric; v_cp4 numeric; v_cp5 numeric;
  v_mq1 int;    v_mq2 int;    v_mq3 int;    v_mq4 int;    v_mq5 int;
  v_nq1 int;    v_nq2 int;    v_nq3 int;
  v_nd1 date;   v_nd2 date;   v_nd3 date;
  v_mult        int;
  v_thumb       text;
  v_images      jsonb;
  v_videos      jsonb;
  v_cap_ml      int;
  -- M1/M2 2026-06-11: tamanho têxtil canônico + dimensões por SKU
  v_size_code   text;
  v_slen        numeric;
  v_swid        numeric;
  v_SPOT        uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_XBZ         uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_ASIA        uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_SM          uuid := '841cd690-210a-422a-908c-7676828db272';
  m             RECORD; v_val text; v_tx text;
  v_pv_assigns  jsonb := '{}'::jsonb;
  v_vss_assigns jsonb := '{}'::jsonb;
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','raw_nao_encontrado'); END IF;
  v_parent := public.fn_derive_parent_ref(r.supplier_id, r.supplier_reference, r.raw_data);

  IF r.supplier_id = v_SPOT THEN
    -- M1 2026-06-11: removidos length_cm/width_cm da exclusão (mappings repontuados
    -- para size_length_cm/size_width_cm e reativados). size_id segue excluído
    -- (catálogo variation_values não-canônico; size_code texto é o padrão).
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=v_SPOT AND sfm.target_table IN('product_variants','variant_supplier_sources')
               AND sfm.is_active=TRUE AND sfm.target_field NOT IN('color_id','size_id','web_sku')
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,v_SPOT);
      EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_supplier_sku:=v_pv_assigns->>'supplier_sku'; v_code:=v_pv_assigns->>'color_code';
    v_cname:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_name'),''),r.raw_data->>'ColorDesc1');
    v_chex:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_hex'),''),r.raw_data->>'ColorHex1');
    v_thumb:=COALESCE(v_pv_assigns->>'selected_thumbnail',v_vss_assigns->>'supplier_thumbnail');
    v_sku:=r.supplier_reference;
    BEGIN v_images:=COALESCE(CASE WHEN v_pv_assigns?'images' THEN(v_pv_assigns->>'images')::jsonb END,CASE WHEN v_vss_assigns?'supplier_images' THEN(v_vss_assigns->>'supplier_images')::jsonb END,'[]'::jsonb); EXCEPTION WHEN OTHERS THEN v_images:='[]'::jsonb; END;
    BEGIN v_videos:=CASE WHEN v_vss_assigns?'supplier_videos' THEN(v_vss_assigns->>'supplier_videos')::jsonb END; EXCEPTION WHEN OTHERS THEN v_videos:=NULL; END;
    v_stock:=public.fn_safe_int(COALESCE(v_vss_assigns->>'quantity',v_vss_assigns->>'stock_main_warehouse',r.stock_data->>'Quantity',r.raw_data->>'StockQuantity'));
    v_cost:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price',r.raw_data->>'Price1'));
    v_cp1:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price_1',r.raw_data->>'Price1'));
    v_cp2:=public.fn_safe_num(v_vss_assigns->>'cost_price_2'); v_cp3:=public.fn_safe_num(v_vss_assigns->>'cost_price_3');
    v_cp4:=public.fn_safe_num(v_vss_assigns->>'cost_price_4'); v_cp5:=public.fn_safe_num(v_vss_assigns->>'cost_price_5');
    v_mq1:=public.fn_safe_int(v_vss_assigns->>'min_qty_1'); v_mq2:=public.fn_safe_int(v_vss_assigns->>'min_qty_2');
    v_mq3:=public.fn_safe_int(v_vss_assigns->>'min_qty_3'); v_mq4:=public.fn_safe_int(v_vss_assigns->>'min_qty_4'); v_mq5:=public.fn_safe_int(v_vss_assigns->>'min_qty_5');
    v_mult:=public.fn_safe_int(COALESCE(v_vss_assigns->>'sale_multiplier',r.raw_data->>'Multiplier'));
    v_nq1:=public.fn_safe_int(v_vss_assigns->>'next_quantity_1'); v_nq2:=public.fn_safe_int(v_vss_assigns->>'next_quantity_2'); v_nq3:=public.fn_safe_int(v_vss_assigns->>'next_quantity_3');
    v_nd1:=CASE WHEN v_vss_assigns->>'next_date_1'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_1',10)::date END;
    v_nd2:=CASE WHEN v_vss_assigns->>'next_date_2'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_2',10)::date END;
    v_nd3:=CASE WHEN v_vss_assigns->>'next_date_3'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_3',10)::date END;
    -- M1/M2 2026-06-11: tamanho + dims têxteis + capacity (mapping ativo era descartado)
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');
    v_slen:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_length_cm',',','.'));
    v_swid:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_width_cm',',','.'));
    v_cap_ml:=COALESCE(public.fn_safe_int(v_pv_assigns->>'capacity_ml'),
                       public.fn_parse_capacity_ml(NULLIF(TRIM(r.raw_data->>'Capacity'),'')));

  ELSIF r.supplier_id = v_SM THEN
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=v_SM AND sfm.target_table IN('product_variants','variant_supplier_sources') AND sfm.is_active=TRUE
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,v_SM); EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_cname:=public.fn_extract_color_from_title(r.raw_data->>'titulo');
    v_chex:=(SELECT split_part(item,'|',2) FROM unnest(string_to_array(r.raw_data->>'produtos_similares',';')) item WHERE split_part(item,'|',1)=r.supplier_reference AND split_part(item,'|',2)~*'^#[0-9a-f]{6}$' LIMIT 1);
    v_supplier_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'supplier_sku'),''),r.supplier_reference);
    v_sku:=r.supplier_reference;
    v_stock:=public.fn_safe_int(COALESCE(v_pv_assigns->>'stock_quantity',r.raw_data->>'estoque'));
    v_cost:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price',r.raw_data->>'preco_sem_gravacao_sem_impostos'));
    v_cp1:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_1',r.raw_data->>'preco_sem_gravacao_sem_impostos'));
    v_cp2:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_2',r.raw_data->>'preco_com_gravacao_sem_impostos'));
    v_cp3:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_3',r.raw_data->>'preco_sem_gravacao_com_impostos'));
    v_cp4:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_4',r.raw_data->>'preco_com_gravacao_com_impostos'));
    v_mq1:=public.fn_safe_int(COALESCE(v_pv_assigns->>'min_qty_1',r.raw_data->>'quantidade_minima_sugerida'));
    v_thumb:=NULLIF(TRIM(COALESCE(v_pv_assigns->>'supplier_thumbnail',r.raw_data->>'url_foto')),'');
    BEGIN v_images:=CASE WHEN v_pv_assigns?'supplier_images' THEN(v_pv_assigns->>'supplier_images')::jsonb ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_images:=NULL; END;
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');

  ELSIF r.supplier_id = v_XBZ THEN
    v_apiid        := r.raw_data->>'CorWebPrincipalId';
    v_cname        := r.raw_data->>'CorWebPrincipal';
    v_supplier_sku := r.raw_data->>'CodigoComposto';
    v_stock        := GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0));
    v_cost         := public.fn_safe_num(r.raw_data->>'PrecoVenda');
    v_sku          := 'XBZ-'||r.supplier_reference;
    v_mult         := CASE WHEN public.fn_safe_int(r.raw_data->>'Multiplos')>0 THEN public.fn_safe_int(r.raw_data->>'Multiplos') ELSE NULL END;
    v_mq1          := CASE WHEN public.fn_safe_int(r.raw_data->>'VendaMinima')>0 THEN public.fn_safe_int(r.raw_data->>'VendaMinima') ELSE NULL END;
    v_cap_ml := CASE
        WHEN r.raw_data->>'Nome' IS NOT NULL
         AND r.raw_data->>'Nome' !~* '(127v|220v|led|lampada|lâmpada|pisca)'
        THEN public.extract_capacity_ml(r.raw_data->>'Nome')
        ELSE NULL
    END;
    v_thumb := CASE
        WHEN r.raw_data->>'ImageLink' LIKE 'https://%' OR r.raw_data->>'ImageLink' LIKE 'http://%' THEN r.raw_data->>'ImageLink'
        WHEN r.raw_data->>'ImageLink' LIKE 'hhttps://%' THEN SUBSTRING(r.raw_data->>'ImageLink' FROM 2)
        WHEN r.raw_data->>'ImageLink' LIKE 'htt%brindes.com.br%' THEN 'https://cdn.xbzbrindes.com.br'||SUBSTRING(r.raw_data->>'ImageLink' FROM POSITION('brindes.com.br' IN r.raw_data->>'ImageLink')+14)
        ELSE NULL END;
    BEGIN v_images:=CASE WHEN r.site_data->'imagens' IS NOT NULL AND jsonb_array_length(r.site_data->'imagens')>0 THEN r.site_data->'imagens' ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_images:=NULL; END;
    BEGIN v_videos:=CASE WHEN (r.site_data->'video'->>'indicador')::boolean=true AND r.site_data->'video'->>'embed_id' IS NOT NULL
        THEN jsonb_build_array(jsonb_build_object('embed_id',r.site_data->'video'->>'embed_id','embed_url',r.site_data->'video'->>'embed_url','watch_url',r.site_data->'video'->>'watch_url','plataforma','youtube','indicador',true))
        ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_videos:=NULL; END;
    v_nd1:=CASE WHEN r.raw_data->>'ReposicaoDataPrevista' IS NOT NULL AND LEFT(r.raw_data->>'ReposicaoDataPrevista',4)!='0001' THEN LEFT(r.raw_data->>'ReposicaoDataPrevista',10)::date ELSE NULL END;
    v_nq1:=CASE WHEN r.raw_data->>'QuantidadeDisponivelEstoquePrincipal' IS NOT NULL AND GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0))>GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0)) THEN GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0)-GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0))) ELSE NULL END;

  ELSIF r.supplier_id = v_ASIA THEN
    v_cname:=r.raw_data->>'var_cor_nome'; v_chex:=r.raw_data->>'var_cor_hex';
    v_supplier_sku:=COALESCE(r.raw_data->>'var_referencia',r.supplier_reference);
    v_stock:=public.fn_safe_int(COALESCE(r.stock_data->>'qtd_estoque',r.raw_data->>'var_estoque'));
    v_cost:=public.fn_safe_num(r.raw_data->>'preco'); v_sku:='ASIA-'||r.supplier_reference;
    v_nd1:=CASE WHEN COALESCE(r.stock_data->'previsao_entrega'->0->>'data',r.raw_data->'previsao_entrega'->0->>'data')~'^\d{4}-\d{2}-\d{2}' THEN LEFT(COALESCE(r.stock_data->'previsao_entrega'->0->>'data',r.raw_data->'previsao_entrega'->0->>'data'),10)::date END;
    v_nq1:=public.fn_safe_int(COALESCE(r.stock_data->'previsao_entrega'->0->>'quantidade',r.raw_data->'previsao_entrega'->0->>'quantidade'));
  ELSE
    -- DE-PARA genérico (2026-06-11, Fase 6): fornecedores sem branch dedicado
    -- leem supplier_field_mappings (product_variants/VSS) como SPOT/SM,
    -- com fallback nas chaves convencionais do feed.
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=r.supplier_id AND sfm.target_table IN('product_variants','variant_supplier_sources') AND sfm.is_active=TRUE
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,r.supplier_id); EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_cname:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_name'),''),r.raw_data->>'cor');
    v_chex:=NULLIF(TRIM(v_pv_assigns->>'color_hex'),'');
    v_supplier_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'supplier_sku'),''),NULLIF(TRIM(r.raw_data->>'sku_fornecedor'),''),r.supplier_reference);
    v_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'sku'),''),r.supplier_reference);
    v_stock:=public.fn_safe_int(COALESCE(v_pv_assigns->>'stock_quantity',v_vss_assigns->>'quantity',r.raw_data->>'estoque'));
    v_cost:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price',v_pv_assigns->>'cost_price',r.raw_data->>'preco_custo',r.raw_data->>'preco_base',r.raw_data->>'preco'));
    v_cp1:=v_cost;
    v_thumb:=NULLIF(TRIM(COALESCE(v_pv_assigns->>'supplier_thumbnail',v_vss_assigns->>'supplier_thumbnail',r.raw_data->>'imagem_principal',r.raw_data->>'url_foto')),'');
    -- M2 2026-06-11: fornecedores genéricos também herdam size via de-para
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');
    v_slen:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_length_cm',',','.'));
    v_swid:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_width_cm',',','.'));
    v_cap_ml:=COALESCE(v_cap_ml,public.fn_safe_int(v_pv_assigns->>'capacity_ml'));
  END IF;

  -- CLAMPS universais (2026-06-11, achados #5/#6 da simulação):
  -- estoque negativo não existe no domínio; custo fora de (0, 999999.9999]
  -- (teto do VSS numeric(10,4)) é lixo de feed e não entra na Silver.
  v_stock := GREATEST(0, v_stock);
  IF v_cost  IS NOT NULL AND (v_cost  < 0 OR v_cost  > 999999.9999) THEN v_cost  := NULL; END IF;
  IF v_cp1   IS NOT NULL AND (v_cp1   < 0 OR v_cp1   > 999999.9999) THEN v_cp1   := NULL; END IF;
  IF v_cp2   IS NOT NULL AND (v_cp2   < 0 OR v_cp2   > 999999.9999) THEN v_cp2   := NULL; END IF;
  IF v_cp3   IS NOT NULL AND (v_cp3   < 0 OR v_cp3   > 999999.9999) THEN v_cp3   := NULL; END IF;
  IF v_cp4   IS NOT NULL AND (v_cp4   < 0 OR v_cp4   > 999999.9999) THEN v_cp4   := NULL; END IF;
  IF v_cp5   IS NOT NULL AND (v_cp5   < 0 OR v_cp5   > 999999.9999) THEN v_cp5   := NULL; END IF;
  -- CLAMPS M1/M2 (2026-06-11, simulação 54 casos adversariais):
  -- dims têxteis fora de (0, 300] cm e capacidade fora de (0, 100000] mL são lixo de feed.
  IF v_slen IS NOT NULL AND (v_slen <= 0 OR v_slen > 300) THEN v_slen := NULL; END IF;
  IF v_swid IS NOT NULL AND (v_swid <= 0 OR v_swid > 300) THEN v_swid := NULL; END IF;
  IF v_cap_ml IS NOT NULL AND (v_cap_ml <= 0 OR v_cap_ml > 100000) THEN v_cap_ml := NULL; END IF;
  IF v_size_code IS NOT NULL AND length(v_size_code) > 10 THEN v_size_code := NULL; END IF;

  SELECT * INTO v_col FROM public.fn_match_supplier_color(r.supplier_id,v_code,v_apiid,v_cname,v_chex);
  -- FIX 2026-06-11: as 3 atribuições abaixo estavam na MESMA linha de um
  -- comentário `--` (patch 2026-06-09) e nunca executavam; color_code e
  -- color_hex saíam NULL. Agora em linhas próprias.
  v_fname:=public.fn_normalize_product_name(COALESCE(v_col.color_name,v_cname));
  v_fcode:=COALESCE(v_col.color_code,v_code);
  v_fhex:=COALESCE(v_col.color_hex,v_chex);
  -- SPOT CANONICAL CODE GUARD (pipeline-proof 2026-06-09):
  -- Preserva código 3-dígitos da API quando fn_match_supplier_color
  -- retorna código legado 2-dígitos via fallback de nome.
  IF r.supplier_id = v_SPOT AND v_code IS NOT NULL
     AND length(v_code) = 3 AND COALESCE(length(v_fcode), 0) < 3 THEN
    v_fcode := v_code;
  END IF;
  v_canonical_id:=public.fn_match_canonical_color(v_fname,v_fhex);

  INSERT INTO public.produtos_padronizacao_variantes AS pv (
    raw_id,supplier_id,parent_reference,variant_reference,sku,supplier_sku,color_name,color_code,color_hex,color_id,
    stock_quantity,cost_price,is_active,status,capacity_ml,
    cost_price_1,cost_price_2,cost_price_3,cost_price_4,cost_price_5,
    min_qty_1,min_qty_2,min_qty_3,min_qty_4,min_qty_5,
    next_quantity_1,next_quantity_2,next_quantity_3,next_date_1,next_date_2,next_date_3,
    sale_multiplier,supplier_thumbnail,supplier_images,supplier_videos,
    size_code,size_length_cm,size_width_cm
  ) VALUES (
    r.id,r.supplier_id,v_parent,r.supplier_reference,v_sku,v_supplier_sku,v_fname,v_fcode,v_fhex,v_canonical_id,
    v_stock,v_cost,true,'standardized'::public.produtos_padronizacao_status,v_cap_ml,
    v_cp1,v_cp2,v_cp3,v_cp4,v_cp5,
    v_mq1,v_mq2,v_mq3,v_mq4,v_mq5,
    v_nq1,v_nq2,v_nq3,v_nd1,v_nd2,v_nd3,
    v_mult,v_thumb,v_images,v_videos,
    v_size_code,v_slen,v_swid
  )
  ON CONFLICT (supplier_id,variant_reference) DO UPDATE SET
    raw_id=EXCLUDED.raw_id,parent_reference=EXCLUDED.parent_reference,sku=EXCLUDED.sku,supplier_sku=EXCLUDED.supplier_sku,
    color_name=EXCLUDED.color_name,color_code=EXCLUDED.color_code,color_hex=EXCLUDED.color_hex,
    color_id=COALESCE(EXCLUDED.color_id,pv.color_id),
    stock_quantity=EXCLUDED.stock_quantity,cost_price=EXCLUDED.cost_price,is_active=EXCLUDED.is_active,status=EXCLUDED.status,
    capacity_ml=COALESCE(EXCLUDED.capacity_ml, pv.capacity_ml),
    cost_price_1=EXCLUDED.cost_price_1,cost_price_2=EXCLUDED.cost_price_2,cost_price_3=EXCLUDED.cost_price_3,
    cost_price_4=EXCLUDED.cost_price_4,cost_price_5=EXCLUDED.cost_price_5,
    min_qty_1=EXCLUDED.min_qty_1,min_qty_2=EXCLUDED.min_qty_2,min_qty_3=EXCLUDED.min_qty_3,
    min_qty_4=EXCLUDED.min_qty_4,min_qty_5=EXCLUDED.min_qty_5,
    next_quantity_1=EXCLUDED.next_quantity_1,next_quantity_2=EXCLUDED.next_quantity_2,next_quantity_3=EXCLUDED.next_quantity_3,
    next_date_1=EXCLUDED.next_date_1,next_date_2=EXCLUDED.next_date_2,next_date_3=EXCLUDED.next_date_3,
    sale_multiplier=EXCLUDED.sale_multiplier,
    supplier_thumbnail=EXCLUDED.supplier_thumbnail,supplier_images=EXCLUDED.supplier_images,supplier_videos=EXCLUDED.supplier_videos,
    size_code=COALESCE(EXCLUDED.size_code, pv.size_code),
    size_length_cm=COALESCE(EXCLUDED.size_length_cm, pv.size_length_cm),
    size_width_cm=COALESCE(EXCLUDED.size_width_cm, pv.size_width_cm),
    updated_at=now()
  RETURNING pv.id INTO v_var_id;

  RETURN jsonb_build_object(
    'success',true,'variante_id',v_var_id,'parent',v_parent,'cor',v_fname,
    'capacity_ml',v_cap_ml,'thumbnail',v_thumb IS NOT NULL,
    'images_count',CASE WHEN v_images IS NOT NULL THEN jsonb_array_length(v_images) ELSE 0 END,
    'has_video',v_videos IS NOT NULL,'cost_price',v_cost,'sale_multiplier',v_mult,'min_qty_1',v_mq1,
    'next_date_1',v_nd1,'next_quantity_1',v_nq1,
    'size_code',v_size_code,'size_length_cm',v_slen,'size_width_cm',v_swid
  );
END;
$function$
;

-- fn_super_filtro_facets(text,text,uuid,text[],boolean,numeric,numeric,text[],boolean,boolean,boolean,boolean,text[],text[],text[],text[],boolean)
-- md5(pg_get_functiondef) em producao: ae9d0b7db4e4e1562918360db506f49a
CREATE OR REPLACE FUNCTION public.fn_super_filtro_facets(p_search_term text DEFAULT NULL::text, p_category_slug text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid, p_brands text[] DEFAULT NULL::text[], p_only_in_stock boolean DEFAULT false, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric, p_target_audiences text[] DEFAULT NULL::text[], p_is_kit boolean DEFAULT NULL::boolean, p_is_textil boolean DEFAULT NULL::boolean, p_is_thermal boolean DEFAULT NULL::boolean, p_has_gift_box boolean DEFAULT NULL::boolean, p_material_groups text[] DEFAULT NULL::text[], p_technique_groups text[] DEFAULT NULL::text[], p_color_groups text[] DEFAULT NULL::text[], p_date_slugs text[] DEFAULT NULL::text[], p_endomarketing boolean DEFAULT NULL::boolean)
 RETURNS TABLE(facet_type text, facet_value text, facet_slug text, product_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE
  v_search_normalized text;
  v_tsquery           tsquery;
  v_category_uuid     uuid;
BEGIN
  IF p_search_term IS NOT NULL AND length(trim(p_search_term)) > 0 THEN
    v_search_normalized := lower(unaccent(trim(p_search_term)));
    BEGIN
      v_tsquery := websearch_to_tsquery('portuguese', unaccent(trim(p_search_term)));
    EXCEPTION WHEN OTHERS THEN v_tsquery := NULL; END;
    PERFORM set_config('pg_trgm.similarity_threshold', '0.2', true);
  END IF;

  IF p_category_id IS NOT NULL THEN
    v_category_uuid := p_category_id;
  ELSIF p_category_slug IS NOT NULL THEN
    SELECT c.id INTO v_category_uuid FROM categories c WHERE c.slug = p_category_slug LIMIT 1;
  END IF;

  RETURN QUERY
  WITH
  mat_filter   AS (SELECT DISTINCT pm.product_id FROM product_materials pm JOIN material_types mt ON mt.id=pm.material_id JOIN material_groups mg ON mg.id=mt.group_id WHERE p_material_groups IS NOT NULL AND mg.name=ANY(p_material_groups) AND pm.is_active=true),
  tech_filter  AS (SELECT DISTINCT pat.product_id FROM print_area_techniques pat JOIN tabela_preco_gravacao_oficial tpgo ON tpgo.id=pat.tabela_preco_id WHERE p_technique_groups IS NOT NULL AND tpgo.grupo_tecnica=ANY(p_technique_groups) AND pat.is_active=true),
  color_filter AS (SELECT DISTINCT pv.product_id FROM product_variants pv JOIN color_variations cv ON cv.id=pv.color_id JOIN color_groups cg ON cg.id=cv.group_id WHERE p_color_groups IS NOT NULL AND cg.name=ANY(p_color_groups) AND pv.is_active=true),
  date_filter  AS (SELECT DISTINCT pcd.product_id FROM product_commemorative_dates pcd JOIN commemorative_dates cd ON cd.id=pcd.commemorative_date_id WHERE p_date_slugs IS NOT NULL AND cd.slug=ANY(p_date_slugs) AND pcd.is_active=true),
  endo_filter  AS (SELECT DISTINCT pt.product_id FROM product_tags pt JOIN tags t ON t.id=pt.tag_id WHERE p_endomarketing=true AND t.slug='endomarketing' AND t.is_active=true),

  -- Conjunto base de produtos que passam nos filtros atuais
  base_ids AS (
    SELECT p.id
    FROM products p
    LEFT JOIN product_category_assignments pca ON pca.product_id=p.id AND pca.is_primary=true
    WHERE p.is_active=true AND p.is_deleted IS NOT TRUE
      AND (v_search_normalized IS NULL OR (v_tsquery IS NOT NULL AND p.search_vector@@v_tsquery) OR p.name%v_search_normalized OR lower(p.sku) LIKE '%'||v_search_normalized||'%')
      AND (v_category_uuid IS NULL OR pca.category_id=v_category_uuid OR p.main_category_id=v_category_uuid)
      AND (p_brands IS NULL OR p.brand=ANY(p_brands))
      AND (NOT p_only_in_stock OR p.is_stockout=false)
      AND (p_min_price IS NULL OR p.sale_price>=p_min_price)
      AND (p_max_price IS NULL OR p.sale_price<=p_max_price)
      AND (p_target_audiences IS NULL OR p.target_audience&&p_target_audiences)
      AND (p_is_kit IS NULL OR p.is_kit=p_is_kit)
      AND (p_is_textil IS NULL OR p.is_textil=p_is_textil)
      AND (p_is_thermal IS NULL OR p.is_thermal=p_is_thermal)
      AND (p_has_gift_box IS NULL OR p.has_gift_box=p_has_gift_box)
      AND (p_material_groups IS NULL  OR EXISTS(SELECT 1 FROM mat_filter   mf WHERE mf.product_id=p.id))
      AND (p_technique_groups IS NULL OR EXISTS(SELECT 1 FROM tech_filter  tf WHERE tf.product_id=p.id))
      AND (p_color_groups IS NULL     OR EXISTS(SELECT 1 FROM color_filter cf WHERE cf.product_id=p.id))
      AND (p_date_slugs IS NULL       OR EXISTS(SELECT 1 FROM date_filter  df WHERE df.product_id=p.id))
      AND (p_endomarketing IS NULL OR p_endomarketing=false OR EXISTS(SELECT 1 FROM endo_filter ef WHERE ef.product_id=p.id))
  )
  -- Brand facets
  SELECT 'brand', p.brand::text, LOWER(REGEXP_REPLACE(p.brand,'[^a-zA-Z0-9]','-','g'))::text, COUNT(DISTINCT p.id)
  FROM products p JOIN base_ids b ON b.id=p.id WHERE p.brand IS NOT NULL
  GROUP BY p.brand HAVING COUNT(DISTINCT p.id)>0

  UNION ALL
  -- Cor facets
  SELECT 'cor', cg.name, cg.slug, COUNT(DISTINCT b.id)
  FROM base_ids b JOIN product_variants pv ON pv.product_id=b.id AND pv.is_active=true
  JOIN color_variations cv ON cv.id=pv.color_id JOIN color_groups cg ON cg.id=cv.group_id
  GROUP BY cg.id,cg.name,cg.slug HAVING COUNT(DISTINCT b.id)>0

  UNION ALL
  -- Material facets
  SELECT 'material', mg.name, mg.slug, COUNT(DISTINCT b.id)
  FROM base_ids b JOIN product_materials pm ON pm.product_id=b.id AND pm.is_active=true
  JOIN material_types mt ON mt.id=pm.material_id JOIN material_groups mg ON mg.id=mt.group_id
  GROUP BY mg.id,mg.name,mg.slug HAVING COUNT(DISTINCT b.id)>0

  UNION ALL
  -- Técnica facets
  SELECT 'tecnica', tpgo.grupo_tecnica, LOWER(tpgo.grupo_tecnica), COUNT(DISTINCT b.id)
  FROM base_ids b JOIN print_area_techniques pat ON pat.product_id=b.id AND pat.is_active=true
  JOIN tabela_preco_gravacao_oficial tpgo ON tpgo.id=pat.tabela_preco_id
  WHERE tpgo.grupo_tecnica IS NOT NULL
  GROUP BY tpgo.grupo_tecnica HAVING COUNT(DISTINCT b.id)>0

  UNION ALL
  -- Target audience facets
  SELECT 'target_audience', 
    CASE val WHEN 'corporativo' THEN 'Corporativo' WHEN 'feminino' THEN 'Feminino'
             WHEN 'masculino' THEN 'Masculino' WHEN 'infantil' THEN 'Infantil'
             WHEN 'esportivo' THEN 'Esportivo' WHEN 'unissex' THEN 'Unissex'
             ELSE INITCAP(val) END,
    val, COUNT(DISTINCT b.id)
  FROM base_ids b JOIN products p ON p.id=b.id, UNNEST(p.target_audience) AS val
  GROUP BY val HAVING COUNT(DISTINCT b.id)>0;
END;
$function$
;

-- fn_super_filtro_opcoes()
-- md5(pg_get_functiondef) em producao: de04214067cf0e30a65c8536d7bec3d2
CREATE OR REPLACE FUNCTION public.fn_super_filtro_opcoes()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    -- Tamanhos disponíveis (apenas produtos com has_sizes=true)
    'tamanhos', (
      SELECT jsonb_agg(DISTINCT jsonb_build_object(
        'code',  pv.size_code,
        'total', cnt.total
      ) ORDER BY jsonb_build_object('code', pv.size_code, 'total', cnt.total))
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id AND p.is_active=true AND p.is_deleted=false
      JOIN (
        SELECT size_code, COUNT(DISTINCT product_id) AS total
        FROM product_variants
        WHERE is_active=true AND size_code IS NOT NULL
        GROUP BY size_code
      ) cnt ON cnt.size_code = pv.size_code
      WHERE pv.is_active=true AND pv.size_code IS NOT NULL
    ),
    -- Público-alvo distintos
    'publico_alvo', (
      SELECT jsonb_agg(jsonb_build_object('value', aud, 'total', cnt))
      FROM (
        SELECT unnest(target_audience) AS aud, COUNT(*) AS cnt
        FROM products
        WHERE is_active=true AND is_deleted=false
          AND target_audience IS NOT NULL
          AND array_length(target_audience,1) > 0
        GROUP BY aud
        ORDER BY cnt DESC
      ) t
    ),
    -- Gênero com contagem real
    'genero', (
      SELECT jsonb_agg(jsonb_build_object('value', gender, 'total', cnt))
      FROM (
        SELECT gender, COUNT(*) AS cnt
        FROM products
        WHERE is_active=true AND is_deleted=false AND gender IS NOT NULL
        GROUP BY gender ORDER BY cnt DESC
      ) t
    ),
    -- Acabamentos disponíveis
    'acabamento', (
      SELECT jsonb_agg(jsonb_build_object('value', fin, 'total', cnt))
      FROM (
        SELECT unnest(surface_finish) AS fin, COUNT(*) AS cnt
        FROM products
        WHERE is_active=true AND is_deleted=false
          AND surface_finish IS NOT NULL AND surface_finish <> '{}'
        GROUP BY fin ORDER BY cnt DESC
      ) t
    ),
    -- Técnicas de gravação (canonical)
    'tecnicas', (
      SELECT jsonb_agg(jsonb_build_object('value', engraving_type, 'total', cnt))
      FROM (
        SELECT engraving_type, COUNT(*) AS cnt
        FROM products
        WHERE is_active=true AND is_deleted=false AND engraving_type IS NOT NULL
        GROUP BY engraving_type ORDER BY cnt DESC
      ) t
    ),
    -- Stats gerais
    'total_produtos', (SELECT COUNT(*) FROM products WHERE is_active=true AND is_deleted=false),
    'em_estoque', (SELECT COUNT(*) FROM products WHERE is_active=true AND is_deleted=false AND stock_quantity > 0),
    'com_personalizacao', (SELECT COUNT(*) FROM products WHERE is_active=true AND is_deleted=false AND allows_personalization=true),
    'gerado_em', now()
  );
$function$
;

-- fn_super_filtro_price_range(text[],text,text[],boolean,boolean,boolean)
-- md5(pg_get_functiondef) em producao: effbaca9cd6e73f2ef719a685c472ed2
CREATE OR REPLACE FUNCTION public.fn_super_filtro_price_range(p_brands text[] DEFAULT NULL::text[], p_category_slug text DEFAULT NULL::text, p_target_audiences text[] DEFAULT NULL::text[], p_is_textil boolean DEFAULT NULL::boolean, p_is_thermal boolean DEFAULT NULL::boolean, p_only_in_stock boolean DEFAULT false)
 RETURNS TABLE(price_min numeric, price_max numeric, price_p25 numeric, price_p75 numeric, price_median numeric, price_avg numeric, total_with_price bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
  SELECT
    MIN(p.sale_price) FILTER (WHERE p.sale_price >= 1)::numeric              AS price_min,
    MAX(p.sale_price)::numeric                                                AS price_max,
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY p.sale_price)::numeric      AS price_p25,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY p.sale_price)::numeric      AS price_p75,
    PERCENTILE_CONT(0.5)  WITHIN GROUP (ORDER BY p.sale_price)::numeric      AS price_median,
    ROUND(AVG(p.sale_price), 2)::numeric                                     AS price_avg,
    COUNT(*)                                                                  AS total_with_price
  FROM products p
  LEFT JOIN product_category_assignments pca ON pca.product_id = p.id AND pca.is_primary = true
  LEFT JOIN categories c ON c.id = pca.category_id
  WHERE p.is_active = true
    AND p.is_deleted IS NOT TRUE
    AND p.sale_price IS NOT NULL AND p.sale_price > 0
    AND (p_brands IS NULL OR p.brand = ANY(p_brands))
    AND (p_category_slug IS NULL OR c.slug = p_category_slug)
    AND (p_target_audiences IS NULL OR p.target_audience && p_target_audiences)
    AND (p_is_textil IS NULL OR p.is_textil = p_is_textil)
    AND (p_is_thermal IS NULL OR p.is_thermal = p_is_thermal)
    AND (NOT p_only_in_stock OR p.is_stockout = false);
$function$
;

-- fn_sync_dynamic_collections()
-- md5(pg_get_functiondef) em producao: 44cdf8ce73894d5cc990dde3bd5871ac
CREATE OR REPLACE FUNCTION public.fn_sync_dynamic_collections()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_nov_id   uuid := 'a1b2c3d4-0001-0000-0000-000000000001';
    v_stock_id uuid := 'a1b2c3d4-0002-0000-0000-000000000002';
    v_textil_id uuid := 'be449327-bb3c-4382-a564-f6151e63c410';
    v_ins_nov  int := 0;
    v_del_nov  int := 0;
    v_ins_stk  int := 0;
    v_del_stk  int := 0;
    v_ins_txt  int := 0;
BEGIN
    -- === NOVIDADES: adicionar produtos com novelty ativa ===
    INSERT INTO b2b_collection_products (b2b_collection_id, product_id, display_order, added_at)
    SELECT v_nov_id, pn.product_id,
           ROW_NUMBER() OVER (ORDER BY pn.detected_at DESC), now()
    FROM product_novelties pn
    JOIN products p ON p.id = pn.product_id
    WHERE pn.is_active = true AND p.is_active = true
    ON CONFLICT (b2b_collection_id, product_id) DO NOTHING;
    GET DIAGNOSTICS v_ins_nov = ROW_COUNT;

    -- Remover produtos cujas novelties expiraram da coleção Novidades
    DELETE FROM b2b_collection_products bcp
    WHERE bcp.b2b_collection_id = v_nov_id
      AND NOT EXISTS (
        SELECT 1 FROM product_novelties pn
        WHERE pn.product_id = bcp.product_id AND pn.is_active = true
      );
    GET DIAGNOSTICS v_del_nov = ROW_COUNT;

    -- === STOCKOUT: adicionar/remover baseado em flag ===
    INSERT INTO b2b_collection_products (b2b_collection_id, product_id, display_order, added_at)
    SELECT v_stock_id, p.id, ROW_NUMBER() OVER (ORDER BY p.name), now()
    FROM products p
    WHERE p.is_active = true AND p.is_stockout = true
    ON CONFLICT (b2b_collection_id, product_id) DO NOTHING;
    GET DIAGNOSTICS v_ins_stk = ROW_COUNT;

    DELETE FROM b2b_collection_products bcp
    WHERE bcp.b2b_collection_id = v_stock_id
      AND NOT EXISTS (
        SELECT 1 FROM products p
        WHERE p.id = bcp.product_id AND p.is_active = true AND p.is_stockout = true
      );
    GET DIAGNOSTICS v_del_stk = ROW_COUNT;

    -- === TÊXTIL: fechar gap ===
    INSERT INTO b2b_collection_products (b2b_collection_id, product_id, display_order, added_at)
    SELECT v_textil_id, p.id, ROW_NUMBER() OVER (ORDER BY p.name) + 800, now()
    FROM products p
    WHERE p.is_active = true AND p.is_textil = true
    ON CONFLICT (b2b_collection_id, product_id) DO NOTHING;
    GET DIAGNOSTICS v_ins_txt = ROW_COUNT;

    RETURN jsonb_build_object(
        'novidades_adicionados', v_ins_nov, 'novidades_removidos', v_del_nov,
        'stockout_adicionados',  v_ins_stk,  'stockout_removidos',  v_del_stk,
        'textil_adicionados',    v_ins_txt,
        'executed_at', now()
    );
END;
$function$
;

-- fn_sync_is_new_expires_at()
-- md5(pg_get_functiondef) em producao: 153d016385cba353a6d4e425bf898386
CREATE OR REPLACE FUNCTION public.fn_sync_is_new_expires_at()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
/*
  v1_2026-06-13 — Mantém is_new_expires_at sincronizado com product_novelties.
  Chamado pelos jobs de novelty para garantir que a coluna reflita a realidade.
*/
DECLARE
  v_set int := 0;
  v_cleared int := 0;
BEGIN
  -- Setar: produtos is_new=true com novelty ativa mas is_new_expires_at NULL
  WITH d AS (
    UPDATE products p
    SET is_new_expires_at = pn.expires_at, updated_at = now()
    FROM product_novelties pn
    WHERE pn.product_id = p.id
      AND pn.is_active = true
      AND p.is_new = true
      AND (p.is_new_expires_at IS NULL OR p.is_new_expires_at != pn.expires_at)
    RETURNING 1
  ) SELECT count(*) INTO v_set FROM d;

  -- Limpar: produtos is_new=false que ainda têm is_new_expires_at preenchido
  WITH d AS (
    UPDATE products
    SET is_new_expires_at = NULL, updated_at = now()
    WHERE is_new = false
      AND is_new_expires_at IS NOT NULL
    RETURNING 1
  ) SELECT count(*) INTO v_cleared FROM d;

  RAISE NOTICE 'fn_sync_is_new_expires_at: set=% cleared=%', v_set, v_cleared;
  RETURN v_set + v_cleared;
END $function$
;

-- fn_sync_is_stockout_all()
-- md5(pg_get_functiondef) em producao: 7396a0cab8321e895b919f9f8de1f1e1
CREATE OR REPLACE FUNCTION public.fn_sync_is_stockout_all()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_fixed   int;
  v_t0      timestamptz := clock_timestamp();
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_sync_is_stockout_all')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'ts', now());
  END IF;

  -- Sincronizar is_stockout baseado no stock_quantity calculado
  -- Cobre qualquer fornecedor que não atualiza is_stockout no seu sync
  UPDATE products p
  SET 
    is_stockout          = (p.stock_quantity <= 0),
    last_stock_update_at = now(),
    updated_at           = now()
  WHERE p.is_active = true
    AND p.is_stockout IS DISTINCT FROM (p.stock_quantity <= 0);

  GET DIAGNOSTICS v_fixed = ROW_COUNT;

  RETURN jsonb_build_object(
    'version',   'v1_universal_is_stockout_sync',
    'fixed',     v_fixed,
    'segundos',  round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2),
    'ts',        now()
  );
END;
$function$
;

-- fn_sync_product_materials_to_jsonb()
-- md5(pg_get_functiondef) em producao: 279c0829196dd1fe04f681c3bbc0ccd2
CREATE OR REPLACE FUNCTION public.fn_sync_product_materials_to_jsonb()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product_id   UUID;
  v_new_materials JSONB;
  v_primary_mat   TEXT;
BEGIN
  v_product_id := COALESCE(NEW.product_id, OLD.product_id);
  IF v_product_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Guard anti-loop
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- Calcular novos valores a partir dos registros ativos
  SELECT 
    COALESCE(jsonb_agg(mt.name ORDER BY pm2.sort_order, mt.name), '[]'::jsonb),
    (SELECT mt2.name
     FROM product_materials pm3
     JOIN material_types mt2 ON mt2.id = pm3.material_id
     WHERE pm3.product_id = v_product_id AND pm3.is_active = true
     ORDER BY pm3.percentage DESC NULLS LAST, pm3.sort_order ASC
     LIMIT 1)
  INTO v_new_materials, v_primary_mat
  FROM product_materials pm2
  JOIN material_types mt ON mt.id = pm2.material_id
  WHERE pm2.product_id = v_product_id AND pm2.is_active = true;

  -- Atualizar ambos os campos em uma única operação
  UPDATE products
  SET materials     = v_new_materials,
      auto_material = v_primary_mat,
      updated_at    = NOW()
  WHERE id = v_product_id;

  RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- fn_sync_product_view_count()
-- md5(pg_get_functiondef) em producao: 21cd907c61b6846cae4265b21acae60f
CREATE OR REPLACE FUNCTION public.fn_sync_product_view_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE products
    SET view_count = GREATEST(0, COALESCE(view_count, 0) + 1)
    WHERE id = NEW.product_id;

  ELSIF TG_OP = 'DELETE' THEN
    UPDATE products
    SET view_count = GREATEST(0, COALESCE(view_count, 0) - 1)
    WHERE id = OLD.product_id;
  END IF;

  RETURN NULL;
END;
$function$
;

-- fn_sync_products_videos_cache(uuid,boolean)
-- md5(pg_get_functiondef) em producao: 35e61d30c68df898638029422fb1d732
CREATE OR REPLACE FUNCTION public.fn_sync_products_videos_cache(p_supplier_id uuid DEFAULT NULL::uuid, p_dry_run boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_synced   integer := 0;
  v_orphaned integer := 0;
  -- FIXED 2026-06-14: accountHash correto (era cd0f4eee...) — referência semântica
  v_cf_sub CONSTANT text := 'customer-ksi0mrlcw6rwzezz';
BEGIN
  IF p_dry_run THEN
    SELECT COUNT(DISTINCT pv.product_id)
    INTO v_synced
    FROM product_videos pv
    JOIN products p ON p.id = pv.product_id
    WHERE pv.cloudflare_status = 'ready'
      AND pv.is_active = true
      AND (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
      AND (
        p.videos IS NULL 
        OR jsonb_array_length(p.videos) = 0
        OR NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(p.videos) AS v
          WHERE v->>'youtube_id' = pv.source_youtube_id
            AND v->>'plataforma' = 'cloudflare_stream'
        )
      );
    
    RETURN jsonb_build_object(
      'ok', true,
      'mode', 'dry_run',
      'supplier_filter', p_supplier_id,
      'products_to_sync', v_synced
    );
  END IF;

  -- APPLY: rebuilda products.videos a partir de product_videos ready
  WITH product_video_aggregation AS (
    SELECT 
      p.id AS product_id,
      jsonb_agg(
        jsonb_build_object(
          'id',         pv.id::text,
          'youtube_id', pv.source_youtube_id,
          'cf_uid',     CASE WHEN pv.cloudflare_status = 'ready' AND pv.cloudflare_video_id !~ '^(sm_|spot_)' 
                          THEN pv.cloudflare_video_id ELSE NULL END,
          'embed_url',  pv.url_stream,
          'hls_url',    pv.url_hls,
          'thumbnail',  pv.url_thumbnail,
          'watch_url',  pv.url_original,
          'is_primary', COALESCE(pv.is_primary, false),
          'title',      pv.title,
          'plataforma', CASE WHEN pv.cloudflare_status = 'ready' THEN 'cloudflare_stream' ELSE 'youtube' END,
          'duration_s', pv.duration_seconds
        )
        ORDER BY COALESCE(pv.is_primary, false) DESC, pv.display_order, pv.created_at
      ) AS videos_json
    FROM product_videos pv
    JOIN products p ON p.id = pv.product_id
    WHERE pv.is_active = true
      AND (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
    GROUP BY p.id
  ),
  upd AS (
    UPDATE products
    SET videos = pva.videos_json,
        updated_at = NOW()
    FROM product_video_aggregation pva
    WHERE products.id = pva.product_id
      AND (
        products.videos IS NULL
        OR products.videos::text IS DISTINCT FROM pva.videos_json::text
      )
    RETURNING products.id
  )
  SELECT COUNT(*) INTO v_synced FROM upd;

  -- Detectar órfãos
  SELECT COUNT(*) INTO v_orphaned FROM products p
  WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
    AND p.videos IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(p.videos) AS v
      WHERE NOT EXISTS (
        SELECT 1 FROM product_videos pv 
        WHERE pv.product_id = p.id 
          AND pv.source_youtube_id = v->>'youtube_id'
          AND pv.is_active = true
      )
    );

  RETURN jsonb_build_object(
    'ok', true,
    'mode', 'apply',
    'supplier_filter', p_supplier_id,
    'products_synced', v_synced,
    'products_with_orphan_entries', v_orphaned
  );
END;
$function$
;

-- fn_sync_set_image_url()
-- md5(pg_get_functiondef) em producao: 6c6c0416ec53f3527828cb3080c82ab9
CREATE OR REPLACE FUNCTION public.fn_sync_set_image_url()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product_id uuid;
  v_new_url    text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_product_id := OLD.product_id;
  ELSE
    v_product_id := NEW.product_id;
    IF NEW.image_type != 'set' AND (TG_OP = 'INSERT' OR OLD.image_type != 'set') THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT url_cdn INTO v_new_url
  FROM product_images
  WHERE product_id = v_product_id
    AND image_type = 'set'
    AND is_active = true
  ORDER BY display_order ASC, created_at ASC
  LIMIT 1;

  UPDATE products
  SET set_image_url = v_new_url
  WHERE id = v_product_id
    AND (set_image_url IS DISTINCT FROM v_new_url);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[fn_sync_set_image_url] Erro product_id=%: %', v_product_id, SQLERRM;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$
;

-- fn_sync_stock_bronze_to_gold_spot()
-- md5(pg_get_functiondef) em producao: df037ab5827c915789c133a6ca5e0219
CREATE OR REPLACE FUNCTION public.fn_sync_stock_bronze_to_gold_spot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated int;
BEGIN
  WITH source AS (
    SELECT 
      spr.supplier_sku as sku,
      (spr.stock_data->>'Quantity')::int as qty
    FROM supplier_products_raw spr
    JOIN suppliers s ON s.id=spr.supplier_id
    WHERE s.code='STRICKER'
      AND spr.stock_data IS NOT NULL
      AND spr.stock_data->>'Quantity' IS NOT NULL
  )
  UPDATE product_variants pv
  SET 
    stock_quantity = src.qty,
    updated_at = now()
  FROM source src
  WHERE pv.sku = src.sku
    AND (pv.stock_quantity IS DISTINCT FROM src.qty);
  
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN jsonb_build_object('synced_variants', v_updated, 'synced_at', now());
END;
$function$
;

-- fn_trigger_rebuild_swatches_on_image()
-- md5(pg_get_functiondef) em producao: 0fd0f79029eeb2e192d739f0f149c505
CREATE OR REPLACE FUNCTION public.fn_trigger_rebuild_swatches_on_image()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product_id   uuid;
  v_new_swatches jsonb;
BEGIN
  -- Guard 1: não rodar durante bulk import
  IF current_setting('app.bulk_import_mode', true) = 'true' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_product_id := COALESCE(NEW.product_id, OLD.product_id);

  -- Guard 2: só interessa se a imagem tem vínculo de variante ou cor
  -- (imagens genéricas do produto não afetam os swatches)
  IF COALESCE(NEW.variant_id, OLD.variant_id) IS NULL AND
     COALESCE(NEW.color_id,   OLD.color_id)   IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Guard 3: só types relevantes para swatches
  IF COALESCE(NEW.image_type, OLD.image_type) NOT IN ('main','gallery','product') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Recalcular e atualizar apenas se mudou
  v_new_swatches := fn_rebuild_color_swatches(v_product_id);

  UPDATE products
    SET color_swatches = v_new_swatches
  WHERE id = v_product_id
    AND (color_swatches IS DISTINCT FROM v_new_swatches);

  RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- fn_trigger_rebuild_swatches_on_variant()
-- md5(pg_get_functiondef) em producao: dd30e2bcf332a569a116dac97d424e0a
CREATE OR REPLACE FUNCTION public.fn_trigger_rebuild_swatches_on_variant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product_id  uuid;
  v_new_swatches jsonb;
BEGIN
  -- Guard 1: não rodar durante bulk import
  IF current_setting('app.bulk_import_mode', true) = 'true' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_product_id := COALESCE(NEW.product_id, OLD.product_id);

  -- Guard 2: calcular novo valor apenas se necessário
  v_new_swatches := fn_rebuild_color_swatches(v_product_id);

  -- Guard 3: só update se o valor realmente mudou (evita cascata de triggers em products)
  UPDATE products
    SET color_swatches = v_new_swatches
  WHERE id = v_product_id
    AND (color_swatches IS DISTINCT FROM v_new_swatches);

  RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- fn_upsert_stock_to_bronze(text,integer,text,integer)
-- md5(pg_get_functiondef) em producao: dbc8e83dc5480c1982b4f45049ef2b9b
CREATE OR REPLACE FUNCTION public.fn_upsert_stock_to_bronze(p_sku text, p_quantity integer, p_next_date1 text DEFAULT ''::text, p_next_qty1 integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id uuid;
  v_updated int;
BEGIN
  SELECT id INTO v_supplier_id FROM suppliers WHERE code='STRICKER' LIMIT 1;
  
  UPDATE supplier_products_raw
  SET 
    stock_data = jsonb_build_object(
      'Sku', p_sku,
      'Quantity', p_quantity,
      'NextQuantity1', p_next_qty1,
      'NextDate1', COALESCE(p_next_date1, ''),
      '_updated_at', now()::text
    ),
    updated_at = now()
  WHERE supplier_id = v_supplier_id
    AND supplier_sku = p_sku;
  
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN jsonb_build_object('sku', p_sku, 'updated', v_updated, 'quantity', p_quantity);
END;
$function$
;

-- fn_upsert_stocks_bulk_spot(jsonb)
-- md5(pg_get_functiondef) em producao: f1c4868e8cd0b87a067d7a3e3192250c
CREATE OR REPLACE FUNCTION public.fn_upsert_stocks_bulk_spot(p_stocks jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id uuid;
  v_updated     int := 0;
  v_skipped     int := 0;
  v_item        jsonb;
  v_sku         text;
BEGIN
  SELECT id INTO v_supplier_id FROM suppliers WHERE code='STRICKER' LIMIT 1;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_stocks) LOOP

    v_sku := NULLIF(TRIM(COALESCE(
               v_item->>'Sku', v_item->>'WebSku',
               v_item->>'sku', v_item->>'webSku')), '');

    IF v_sku IS NULL THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    UPDATE supplier_products_raw
    SET
      stock_data = jsonb_build_object(
        'Sku',           v_sku,
        'Quantity',      COALESCE(NULLIF(v_item->>'Quantity','')::int, 0),
        -- 6 janelas de reposição (NextQuantity/NextDate 1..6)
        'NextQuantity1', NULLIF(v_item->>'NextQuantity1',''),
        'NextDate1',     NULLIF(v_item->>'NextDate1',''),
        'NextQuantity2', NULLIF(v_item->>'NextQuantity2',''),
        'NextDate2',     NULLIF(v_item->>'NextDate2',''),
        'NextQuantity3', NULLIF(v_item->>'NextQuantity3',''),
        'NextDate3',     NULLIF(v_item->>'NextDate3',''),
        'NextQuantity4', NULLIF(v_item->>'NextQuantity4',''),
        'NextDate4',     NULLIF(v_item->>'NextDate4',''),
        'NextQuantity5', NULLIF(v_item->>'NextQuantity5',''),
        'NextDate5',     NULLIF(v_item->>'NextDate5',''),
        'NextQuantity6', NULLIF(v_item->>'NextQuantity6',''),
        'NextDate6',     NULLIF(v_item->>'NextDate6',''),
        '_updated_at',   now()::text
      ),
      updated_at = now()
    WHERE supplier_id = v_supplier_id
      AND supplier_sku = v_sku;

    IF FOUND THEN
      v_updated := v_updated + 1;
    ELSE
      v_skipped := v_skipped + 1;
    END IF;

  END LOOP;

  RETURN jsonb_build_object(
    'updated',     v_updated,
    'skipped',     v_skipped,
    'total_input', jsonb_array_length(p_stocks),
    'synced_at',   now()
  );
END;
$function$
;

-- fn_video_link_to_products(uuid)
-- md5(pg_get_functiondef) em producao: 4176937ae90674e33dd864fa86341f8b
CREATE OR REPLACE FUNCTION public.fn_video_link_to_products(p_queue_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_queue record;
  v_product_id uuid;
  v_ref text;
  v_count integer := 0;
  v_existing_id uuid;
BEGIN
  SELECT * INTO v_queue FROM video_import_queue WHERE id = p_queue_id;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Guards de integridade: product_videos exige cloudflare_video_id e url_stream
  -- (=cloudflare_embed) NOT NULL. Sem eles não há vídeo Cloudflare válido a vincular.
  IF v_queue.cloudflare_video_id IS NULL OR v_queue.cloudflare_embed IS NULL THEN
    RETURN 0;
  END IF;

  FOREACH v_ref IN ARRAY v_queue.product_references
  LOOP
    SELECT id INTO v_product_id FROM products WHERE supplier_reference = v_ref LIMIT 1;
    IF v_product_id IS NOT NULL THEN
      -- Idempotência segura: se o vídeo já existe p/ este produto, faz UPDATE direto.
      -- Isso evita a colisão entre o trigger BEFORE INSERT (ensure_single_primary_video,
      -- que demove a linha existente) e o ON CONFLICT DO UPDATE (que tentaria atualizar
      -- a mesma linha) — origem do erro "cannot affect row a second time".
      SELECT id INTO v_existing_id
      FROM product_videos
      WHERE product_id = v_product_id
        AND cloudflare_video_id = v_queue.cloudflare_video_id
      LIMIT 1;

      IF v_existing_id IS NOT NULL THEN
        -- is_primary NÃO é alterado (preserva semântica do antigo ON CONFLICT DO UPDATE).
        UPDATE product_videos SET
          url_stream    = v_queue.cloudflare_embed,
          url_hls       = v_queue.cloudflare_hls,
          url_thumbnail = v_queue.cloudflare_thumbnail,
          cloudflare_status = 'ready',
          updated_at = now()
        WHERE id = v_existing_id;
      ELSE
        INSERT INTO product_videos (
          product_id, cloudflare_video_id, source_youtube_id, source_supplier,
          url_stream, url_hls, url_thumbnail, url_original,
          duration_seconds, file_size_bytes, cloudflare_status,
          video_type, is_primary, is_active, organization_id
        ) VALUES (
          v_product_id, v_queue.cloudflare_video_id, v_queue.youtube_id, v_queue.source_supplier,
          v_queue.cloudflare_embed, v_queue.cloudflare_hls, v_queue.cloudflare_thumbnail,
          v_queue.youtube_url, v_queue.cloudflare_duration_seconds, v_queue.file_size_bytes,
          'ready', 'product_video', true, true, '5db5aee1-064b-4ef4-9193-345dcd8274ea'
        );
      END IF;
      v_count := v_count + 1;
      v_existing_id := NULL;
    END IF;
  END LOOP;

  UPDATE video_import_queue SET status = 'linked' WHERE id = p_queue_id AND status = 'done';
  RETURN v_count;
END;
$function$
;

-- fn_xbz_enqueue_videos()
-- md5(pg_get_functiondef) em producao: 41c07dde2fd30cba0124221e1173536d
CREATE OR REPLACE FUNCTION public.fn_xbz_enqueue_videos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enfileirados int := 0;
BEGIN
  INSERT INTO video_import_queue (
    youtube_id,
    youtube_url,
    source_supplier,
    product_references,
    status
  )
  SELECT DISTINCT ON (pv.source_youtube_id)
    pv.source_youtube_id                          AS youtube_id,
    pv.url_original                               AS youtube_url,
    'xbz'                                         AS source_supplier,
    ARRAY[p.supplier_reference]                   AS product_references,
    'pending'                                     AS status
  FROM product_videos pv
  JOIN products p ON p.id = pv.product_id
  WHERE pv.source_supplier = 'xbz'
    AND pv.cloudflare_status = 'youtube'
    AND pv.source_youtube_id IS NOT NULL
    AND p.supplier_reference IS NOT NULL
    -- Não duplicar: não enfileirar se já existe na fila
    AND NOT EXISTS (
      SELECT 1 FROM video_import_queue viq
      WHERE viq.youtube_id = pv.source_youtube_id
        AND viq.source_supplier = 'xbz'
    )
  ORDER BY pv.source_youtube_id, pv.created_at ASC;

  GET DIAGNOSTICS v_enfileirados = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok',              true,
    'enfileirados',    v_enfileirados,
    'fila_pendente',   (SELECT COUNT(*) FROM video_import_queue
                        WHERE source_supplier='xbz' AND status='pending')
  );
END;
$function$
;

-- fn_xbz_enrich_from_site()
-- md5(pg_get_functiondef) em producao: 5ef4f713b66f43bc0ba5b53da115e956
CREATE OR REPLACE FUNCTION public.fn_xbz_enrich_from_site()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_site  jsonb;
    v_ref   text;
BEGIN
    -- Só executa para XBZ
    IF NEW.supplier_id != 'd6718a29-e954-4c1b-bd84-03ea24884900' THEN RETURN NEW; END IF;

    -- ════════════════════════════════════════════════════════════
    -- BLOCO 1: campos que NÃO dependem de site_data
    -- ════════════════════════════════════════════════════════════

    -- Defaults hardcoded
    IF NEW.brand          IS NULL THEN NEW.brand          := 'XBZ Brindes'; END IF;
    IF NEW.product_type   IS NULL THEN NEW.product_type   := 'product';     END IF;
    IF NEW.origin_country IS NULL THEN NEW.origin_country := 'China';       END IF;

    -- Flags booleanas sem fonte → false
    IF NEW.is_online_exclusive IS NULL THEN NEW.is_online_exclusive := false; END IF;
    IF NEW.is_seasonal         IS NULL THEN NEW.is_seasonal         := false; END IF;
    IF NEW.pvc_free            IS NULL THEN NEW.pvc_free            := false; END IF;
    IF NEW.has_sizes           IS NULL THEN NEW.has_sizes           := false; END IF;

    -- is_textil: keywords no nome ou categoria
    IF NEW.is_textil IS NULL THEN
        NEW.is_textil := (
            COALESCE(NEW.name,'') ~* '\m(nylon|neoprene|oxford|lona|poliéster|poliester|tnt|tecido|flanela|algodão|algodao|microfibra|veludo|viscose|moletom|malha|jeans|spandex|lycra|percal|couro sint)\M'
            OR COALESCE(NEW.supplier_type,'') IN (
                'Malas Mochilas Bolsas','Sacolas E Sacochilas',
                'Bolsas Termicas','Necessaires','Guarda Chuva'
            )
        );
    END IF;

    -- Materials: keyword lookup do nome + subtype
    IF NEW.materials IS NULL THEN
        NEW.materials := fn_xbz_derive_materials(NEW.name, NEW.supplier_subtype);
    END IF;

    -- allows_personalization: fallback para engraving_type (mesmo sem site)
    IF NEW.allows_personalization IS NULL THEN
        NEW.allows_personalization := (NEW.engraving_type IS NOT NULL);
    END IF;

    -- Supplier type/subtype das categories (se já preenchidas)
    IF NEW.supplier_type IS NULL AND NEW.supplier_categories IS NOT NULL THEN
        SELECT c->>'nome' INTO NEW.supplier_type
        FROM jsonb_array_elements(NEW.supplier_categories) c
        WHERE (c->>'nivel')::int = 1 LIMIT 1;
        SELECT c->>'path' INTO NEW.supplier_type_code
        FROM jsonb_array_elements(NEW.supplier_categories) c
        WHERE (c->>'nivel')::int = 1 LIMIT 1;
    END IF;
    IF NEW.supplier_subtype IS NULL AND NEW.supplier_categories IS NOT NULL THEN
        SELECT c->>'nome' INTO NEW.supplier_subtype
        FROM jsonb_array_elements(NEW.supplier_categories) c
        WHERE (c->>'nivel')::int = 2 LIMIT 1;
        SELECT c->>'path' INTO NEW.supplier_subtype_code
        FROM jsonb_array_elements(NEW.supplier_categories) c
        WHERE (c->>'nivel')::int = 2 LIMIT 1;
    END IF;

    -- ════════════════════════════════════════════════════════════
    -- Buscar site_data da variante representativa
    -- ════════════════════════════════════════════════════════════
    v_ref := NEW.supplier_reference;
    SELECT spr.site_data INTO v_site
    FROM supplier_products_raw spr
    WHERE spr.supplier_id = NEW.supplier_id
      AND (spr.supplier_reference = v_ref
           OR spr.supplier_reference LIKE v_ref || '-%')
      AND spr.site_status = 'processed'
      AND spr.site_data IS NOT NULL
    ORDER BY
        (spr.site_data->'gravacao'->>'medida_texto' IS NOT NULL) DESC,
        jsonb_array_length(COALESCE(spr.site_data->'relacionados','[]')) DESC,
        jsonb_array_length(COALESCE(spr.site_data->'imagens','[]')) DESC
    LIMIT 1;

    -- Early return se sem site_data (os campos do bloco 1 já foram definidos)
    IF v_site IS NULL THEN RETURN NEW; END IF;

    -- ════════════════════════════════════════════════════════════
    -- BLOCO 2: campos que dependem de site_data
    -- ════════════════════════════════════════════════════════════

    -- Colors (staging)
    IF NEW.colors IS NULL AND jsonb_array_length(COALESCE(v_site->'cores','[]')) > 0 THEN
        NEW.colors := v_site->'cores';
    END IF;

    -- has_colors
    IF NEW.has_colors IS NULL THEN
        NEW.has_colors := jsonb_array_length(COALESCE(v_site->'cores','[]')) > 1;
    END IF;

    -- Description
    IF NEW.description IS NULL AND length(COALESCE(v_site->>'descricao','')) >= 10
       AND v_site->>'descricao' NOT ILIKE 'http%' THEN
        NEW.description := v_site->>'descricao';
    END IF;

    -- Primary image
    IF NEW.primary_image_url IS NULL THEN
        SELECT img->>'url' INTO NEW.primary_image_url
        FROM jsonb_array_elements(COALESCE(v_site->'imagens','[]')) AS img
        WHERE (img->>'principal')::boolean = true LIMIT 1;
        IF NEW.primary_image_url IS NULL OR NEW.primary_image_url NOT ILIKE 'http%' THEN
            NEW.primary_image_url := NULL;
        END IF;
    END IF;

    -- Engraving
    IF NEW.engraving_type IS NULL THEN
        NEW.engraving_type := v_site->'gravacao'->>'medida_texto';
        IF NEW.engraving_type IS NOT NULL THEN
            NEW.allows_personalization := true;
        END IF;
    END IF;

    -- Related references
    IF NEW.related_references IS NULL AND
       jsonb_array_length(COALESCE(v_site->'relacionados','[]')) > 0 THEN
        SELECT jsonb_agg(r->>'codigo') INTO NEW.related_references
        FROM jsonb_array_elements(v_site->'relacionados') AS r
        WHERE (r->>'codigo') IS NOT NULL;
    END IF;

    -- Supplier categories
    IF NEW.supplier_categories IS NULL AND
       jsonb_array_length(COALESCE(v_site->'categorias','[]')) > 0 THEN
        SELECT jsonb_agg(jsonb_build_object(
            'nome',  c->>'nome','path',c->>'path',
            'nivel',(c->>'nivel')::int,'url',c->>'url'))
        INTO NEW.supplier_categories
        FROM jsonb_array_elements(v_site->'categorias') AS c
        WHERE (c->>'nome') IS NOT NULL;
    END IF;

    -- Dimensions (site, se API zerou)
    IF COALESCE(NEW.weight_g, 0) = 0 AND (v_site->>'peso_g') IS NOT NULL THEN
        NEW.weight_g := NULLIF((v_site->>'peso_g')::numeric, 0)::integer;
    END IF;
    IF COALESCE(NEW.height_cm, 0) = 0 THEN
        NEW.height_cm := NULLIF((v_site->'dimensoes'->>'altura_cm')::numeric, 0);
    END IF;
    IF COALESCE(NEW.width_cm, 0) = 0 THEN
        NEW.width_cm := NULLIF((v_site->'dimensoes'->>'largura_cm')::numeric, 0);
    END IF;
    IF NEW.length_cm IS NULL THEN
        NEW.length_cm := CASE
            WHEN (v_site->'dimensoes'->>'profundidade_cm')::numeric BETWEEN 0.1 AND 200
            THEN (v_site->'dimensoes'->>'profundidade_cm')::numeric ELSE NULL END;
    END IF;
    IF NEW.circumference_cm IS NULL THEN
        NEW.circumference_cm := NULLIF((v_site->'dimensoes'->>'circunferencia_cm')::numeric, 0);
    END IF;

    -- capacity_ml via regex do nome
    IF NEW.capacity_ml IS NULL AND NEW.name ~* '(\d+)\s*ml' THEN
        NEW.capacity_ml := (regexp_match(NEW.name, '(\d+)\s*ml', 'i'))[1]::integer;
    END IF;

    -- dimensions_display
    IF NEW.dimensions_display IS NULL THEN
        SELECT INTO NEW.dimensions_display
            CASE WHEN COUNT(*) > 0
                 THEN string_agg(v || 'cm', ' x ' ORDER BY ord)
                 ELSE NULL END
        FROM (VALUES
            (1, COALESCE(NEW.height_cm, 0)::text),
            (2, COALESCE(NEW.width_cm,  0)::text),
            (3, COALESCE(NEW.length_cm, 0)::text)
        ) AS t(ord, v)
        WHERE v::numeric > 0;
    END IF;

    RETURN NEW;
END;
$function$
;

-- fn_xbz_enrich_gold_extractors(uuid,integer,boolean)
-- md5(pg_get_functiondef) em producao: 684cbaa06e384d534c03ffb8e0393ac9
CREATE OR REPLACE FUNCTION public.fn_xbz_enrich_gold_extractors(p_supplier uuid DEFAULT 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid, p_limit integer DEFAULT NULL::integer, p_only_missing boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_material int:=0; v_category int:=0;
BEGIN
  CREATE TEMP TABLE _gold_xbz ON COMMIT DROP AS
    SELECT product_id, name FROM (
      SELECT DISTINCT ON (pr.id) pr.id AS product_id, pr.name, pr.created_at
      FROM public.variant_supplier_sources vss
      JOIN public.product_variants pv ON pv.id=vss.variant_id
      JOIN public.products pr ON pr.id=pv.product_id
      WHERE vss.supplier_id=p_supplier AND pr.name IS NOT NULL
        AND (
          NOT p_only_missing
          OR NOT EXISTS (SELECT 1 FROM public.product_properties pp2
                          WHERE pp2.product_id=pr.id AND pp2.property_code='material_xbz_primary')
        )
      ORDER BY pr.id, pr.created_at DESC
    ) sub
    ORDER BY created_at DESC
    LIMIT COALESCE(p_limit, 1000000000);

  IF NOT EXISTS (SELECT 1 FROM _gold_xbz) THEN
    RETURN jsonb_build_object('produtos_escopo',0,'note','sem_novidades');
  END IF;

  INSERT INTO public.product_properties (product_id, property_code, property_value, source, raw_value)
  SELECT g.product_id, 'material_xbz_primary',
         public.extract_xbz_material_primary(upper(g.name), upper(g.name)),
         'xbz_extractor',
         public.extract_xbz_material_primary(upper(g.name), upper(g.name))
  FROM _gold_xbz g
  WHERE public.extract_xbz_material_primary(upper(g.name), upper(g.name)) IS NOT NULL
    AND btrim(public.extract_xbz_material_primary(upper(g.name), upper(g.name))) <> ''
  ON CONFLICT (product_id, property_code) DO UPDATE
    SET property_value=EXCLUDED.property_value, raw_value=EXCLUDED.raw_value,
        source=EXCLUDED.source, updated_at=now()
  WHERE public.product_properties.source='xbz_extractor';
  GET DIAGNOSTICS v_material = ROW_COUNT;

  INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order)
  SELECT DISTINCT g.product_id, xcat.category_id, false, 995
  FROM _gold_xbz g
  CROSS JOIN LATERAL public.classify_xbz_category(upper(g.name)) xcat
  WHERE xcat.confidence IN ('high','medium')
    AND xcat.category_id IS NOT NULL AND xcat.category_name <> 'NÃO CLASSIFICADO'
  ON CONFLICT (product_id, category_id) DO NOTHING;
  GET DIAGNOSTICS v_category = ROW_COUNT;

  RETURN jsonb_build_object(
    'produtos_escopo', (SELECT count(*) FROM _gold_xbz),
    'material_xbz_upsert', v_material,
    'category_xbz_insert', v_category
  );
END $function$
;

-- fn_xbz_enrich_gold_extractors(uuid,integer)
-- md5(pg_get_functiondef) em producao: 06b7a96cfb076baf0a4b0cd6fc3d6fbd
CREATE OR REPLACE FUNCTION public.fn_xbz_enrich_gold_extractors(p_supplier uuid DEFAULT 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid, p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_material int:=0; v_category int:=0;
BEGIN
  -- Enriquece produtos Gold (via API path) com os extractores XBZ-específicos:
  --   • extract_xbz_material_primary → property 'material_xbz_primary'
  --   • classify_xbz_category        → product_category_assignments (display_order=995)
  -- Idempotente: ON CONFLICT DO UPDATE / DO NOTHING.
  -- Seguro: aditivo, nunca sobrescreve canônico.

  -- Escopo: produtos Gold XBZ que têm nome disponível
  CREATE TEMP TABLE _gold_xbz ON COMMIT DROP AS
    SELECT DISTINCT pr.id AS product_id, pr.name
    FROM public.variant_supplier_sources vss
    JOIN public.product_variants pv ON pv.id=vss.variant_id
    JOIN public.products pr ON pr.id=pv.product_id
    WHERE vss.supplier_id=p_supplier AND pr.name IS NOT NULL
    LIMIT COALESCE(p_limit, 1000000000);

  -- (a) Material primário XBZ
  INSERT INTO public.product_properties (product_id, property_code, property_value, source, raw_value)
  SELECT g.product_id,
         'material_xbz_primary',
         public.extract_xbz_material_primary(upper(g.name), upper(g.name)),
         'xbz_extractor',
         public.extract_xbz_material_primary(upper(g.name), upper(g.name))
  FROM _gold_xbz g
  WHERE public.extract_xbz_material_primary(upper(g.name), upper(g.name)) IS NOT NULL
    AND btrim(public.extract_xbz_material_primary(upper(g.name), upper(g.name))) <> ''
  ON CONFLICT (product_id, property_code) DO UPDATE
    SET property_value=EXCLUDED.property_value, raw_value=EXCLUDED.raw_value,
        source=EXCLUDED.source, updated_at=now()
  WHERE public.product_properties.source <> 'xbz_extractor'   -- nunca sobrescreve manual
     OR public.product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value;
  GET DIAGNOSTICS v_material = ROW_COUNT;

  -- (b) Categorias via classify_xbz_category (alta/média confiança)
  INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order)
  SELECT DISTINCT g.product_id, xcat.category_id, false, 995
  FROM _gold_xbz g
  CROSS JOIN LATERAL public.classify_xbz_category(upper(g.name)) xcat
  WHERE xcat.confidence IN ('high','medium')
    AND xcat.category_id IS NOT NULL
    AND xcat.category_name <> 'NÃO CLASSIFICADO'
  ON CONFLICT (product_id, category_id) DO NOTHING;
  GET DIAGNOSTICS v_category = ROW_COUNT;

  RETURN jsonb_build_object(
    'produtos_escopo', (SELECT count(*) FROM _gold_xbz),
    'material_xbz_upsert', v_material,
    'category_xbz_insert', v_category
  );
END $function$
;

-- fn_xbz_enrich_stock(uuid,text,numeric,numeric,boolean,numeric)
-- md5(pg_get_functiondef) em producao: da6b57f701f3d4cb6a39715eef262db9
CREATE OR REPLACE FUNCTION public.fn_xbz_enrich_stock(p_supplier_id uuid, p_reference text, p_qty numeric DEFAULT NULL::numeric, p_multiplos numeric DEFAULT NULL::numeric, p_disponivel boolean DEFAULT NULL::boolean, p_venda_minima numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated int;
BEGIN
  UPDATE supplier_products_raw
  SET
    raw_data = raw_data || jsonb_strip_nulls(jsonb_build_object(
      'QuantidadeDisponivel', p_qty::text,
      'Multiplos',            p_multiplos::text,
      'Disponivel',           p_disponivel::text,
      'VendaMinima',          p_venda_minima::text,
      '_ruiz_sync_at',        to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    )),
    updated_at = now()
  WHERE supplier_id       = p_supplier_id
    AND supplier_reference = p_reference
    AND raw_data IS NOT NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  RETURN jsonb_build_object(
    'updated', v_updated,
    'reference', p_reference,
    'ts', now()
  );
END;
$function$
;

-- fn_xbz_harvest_image_batch()
-- md5(pg_get_functiondef) em producao: 27d514be14372d63d9526e7a0d2709c9
CREATE OR REPLACE FUNCTION public.fn_xbz_harvest_image_batch()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net'
AS $function$
DECLARE
    v_succeeded integer:=0; v_dup integer:=0; v_failed integer:=0;
    v_rec RECORD; v_inner_json jsonb; v_outcome text; v_cf_url text; v_pi uuid;
    v_existing_pi uuid;   -- FIX: para recuperar product_image_id quando cf_id já existe
    c_tid_main    CONSTANT uuid:='7ea182ff-edcc-4c4c-b7a1-443b07500f6c';
    c_tid_gallery CONSTANT uuid:='1590e144-e3f8-41e6-98f9-f4a25bae496d';
    c_tid_set     CONSTANT uuid:='c305d8b3-9af8-469e-aea5-88208def353f';
    c_tid_ambient CONSTANT uuid:='e8bf8d1f-b6f5-47c1-953b-616d354318a6';
    c_tid_detail  CONSTANT uuid:='055e7e81-61c5-4546-a43c-3256a581966e';
    c_tid_product CONSTANT uuid:='49991e77-2511-482a-bce3-15ab73c2b74f';
    c_org         CONSTANT uuid:='5db5aee1-064b-4ef4-9193-345dcd8274ea';
BEGIN
    FOR v_rec IN
        SELECT m.request_id, m.staging_id, m.cf_custom_id,
               xgs.product_id, xgs.display_order, xgs.source_url, xgs.image_type,
               r.status_code,
               (r.content::jsonb)->'result'->'content'->0->>'text' AS inner_text
        FROM public.xbz_upload_mapping m
        JOIN net._http_response r  ON r.id=m.request_id
        JOIN public.xbz_gallery_staging xgs ON xgs.id=m.staging_id
        WHERE m.status='pending' AND r.status_code IS NOT NULL
    LOOP
        v_inner_json:=NULL;
        BEGIN
            IF v_rec.inner_text LIKE '{%}' THEN v_inner_json:=v_rec.inner_text::jsonb; END IF;
        EXCEPTION WHEN OTHERS THEN v_inner_json:=NULL;
        END;

        v_outcome:=CASE
            WHEN v_inner_json IS NOT NULL AND v_inner_json->>'id' IS NOT NULL THEN 'uploaded'
            WHEN v_rec.inner_text LIKE '%already exists%' OR v_rec.inner_text LIKE '%5414%' THEN 'duplicate'
            WHEN v_rec.status_code!=200 OR v_rec.inner_text ILIKE '%error%'
              OR v_rec.inner_text IS NULL THEN 'error'
            ELSE 'unknown'
        END;

        v_cf_url:='https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/'||v_rec.cf_custom_id||'/public';

        IF v_outcome IN ('uploaded','duplicate') THEN
            v_pi:=NULL;
            v_existing_pi:=NULL;

            -- FIX GAP-4 (relacionado): verificar se cloudflare_image_id já existe em product_images
            -- para evitar violação de unique constraint "product_images_cloudflare_image_id_key"
            SELECT id INTO v_existing_pi
            FROM public.product_images
            WHERE cloudflare_image_id = v_rec.cf_custom_id
            LIMIT 1;

            IF v_existing_pi IS NOT NULL THEN
                -- CF ID já existe: reutilizar o product_image existente sem nova inserção
                v_pi := v_existing_pi;
                v_dup := v_dup + 1;
            ELSE
                INSERT INTO public.product_images (
                    product_id, cloudflare_image_id, url_cdn, url_original,
                    filename, image_type, image_type_id,
                    is_primary, display_order, source_supplier, supplier_code,
                    applies_to_color, is_active, organization_id
                ) VALUES (
                    v_rec.product_id, v_rec.cf_custom_id, v_cf_url, v_rec.source_url,
                    v_rec.cf_custom_id||'.jpg',
                    v_rec.image_type,
                    CASE v_rec.image_type
                        WHEN 'main'    THEN c_tid_main
                        WHEN 'set'     THEN c_tid_set
                        WHEN 'ambient' THEN c_tid_ambient
                        WHEN 'detail'  THEN c_tid_detail
                        WHEN 'product' THEN c_tid_product
                        ELSE c_tid_gallery
                    END,
                    v_rec.display_order=0, v_rec.display_order,
                    'XBZ','XBZ', false, true, c_org
                )
                ON CONFLICT (product_id, filename) WHERE (is_active=true AND filename IS NOT NULL)
                DO UPDATE SET cloudflare_image_id=EXCLUDED.cloudflare_image_id,
                              url_cdn=EXCLUDED.url_cdn,
                              image_type_id=EXCLUDED.image_type_id,
                              updated_at=now()
                RETURNING id INTO v_pi;

                IF v_outcome='duplicate' THEN v_dup:=v_dup+1; ELSE v_succeeded:=v_succeeded+1; END IF;
            END IF;

            UPDATE public.xbz_gallery_staging SET
                cloudflare_image_id = v_rec.cf_custom_id,
                cf_custom_id        = v_rec.cf_custom_id,
                cloudflare_url      = v_cf_url,
                status              = 'uploaded',
                uploaded_at         = now(),
                product_image_id    = v_pi,
                updated_at          = now()
            WHERE id=v_rec.staging_id;

            IF v_rec.display_order=0 THEN
                UPDATE public.products SET primary_image_url=v_cf_url, updated_at=now()
                WHERE id=v_rec.product_id
                  AND (primary_image_url IS NULL OR primary_image_url NOT LIKE '%imagedelivery%');
            END IF;

        ELSE
            UPDATE public.xbz_gallery_staging SET
                status        = 'error',
                error_message = left(coalesce(v_rec.inner_text,'no_response'),200),
                retry_count   = coalesce(retry_count,0)+1,
                updated_at    = now()
            WHERE id=v_rec.staging_id;
            v_failed:=v_failed+1;
        END IF;

        UPDATE public.xbz_upload_mapping SET status=v_outcome, harvested_at=now()
        WHERE request_id=v_rec.request_id;
    END LOOP;

    RETURN jsonb_build_object(
        'succeeded',v_succeeded,'duplicates',v_dup,'failed',v_failed,
        'still_pending',(SELECT COUNT(*) FROM public.xbz_upload_mapping WHERE status='pending')
    );
END $function$
;

-- fn_xbz_link_video(uuid,text,text,text,text,text,integer)
-- md5(pg_get_functiondef) em producao: 9c6fa8b7476b2a5b14fb0f963b69a6e7
CREATE OR REPLACE FUNCTION public.fn_xbz_link_video(p_queue_id uuid, p_youtube_id text, p_cf_stream_uid text, p_url_hls text, p_url_thumbnail text, p_url_embed text, p_duration_seconds integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_updated     int;
  v_product_id  uuid;
  -- FIXED 2026-06-14: accountHash correto ksi0mrlcw6rwzezz (era accountId cd0f4eee...)
  v_cf_sub CONSTANT text := 'customer-ksi0mrlcw6rwzezz';
  v_hls       text;
  v_thumbnail text;
  v_embed     text;
BEGIN
  v_hls       := 'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/manifest/video.m3u8';
  v_thumbnail := 'https://' || v_cf_sub || '.cloudflarestream.com/' || p_cf_stream_uid || '/thumbnails/thumbnail.jpg';
  v_embed     := 'https://iframe.cloudflarestream.com/' || p_cf_stream_uid;

  -- 1. Atualizar product_videos existente (youtube → ready)
  UPDATE product_videos
  SET
    cloudflare_video_id = p_cf_stream_uid,
    url_stream          = v_embed,
    url_hls             = v_hls,
    url_thumbnail       = v_thumbnail,
    cloudflare_status   = 'ready',
    duration_seconds    = COALESCE(p_duration_seconds, duration_seconds),
    uploaded_at         = now(),
    updated_at          = now()
  WHERE source_youtube_id = p_youtube_id
    AND source_supplier   = 'xbz'
    AND is_active         = true
  RETURNING product_id INTO v_product_id;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- 2. Atualizar products.videos JSONB cache
  IF v_product_id IS NOT NULL THEN
    UPDATE products
    SET
      videos = (
        SELECT jsonb_agg(
          CASE
            WHEN entry->>'youtube_id' = p_youtube_id THEN
              jsonb_build_object(
                'id',          (SELECT id::text FROM product_videos
                                WHERE source_youtube_id = p_youtube_id AND source_supplier = 'xbz' LIMIT 1),
                'youtube_id',  p_youtube_id,
                'cf_uid',      p_cf_stream_uid,
                'embed_url',   v_embed,
                'hls_url',     v_hls,
                'thumbnail',   v_thumbnail,
                'watch_url',   entry->>'watch_url',
                'is_primary',  (entry->>'is_primary')::boolean,
                'title',       entry->>'title',
                'plataforma',  'cloudflare_stream',
                'duration_s',  p_duration_seconds
              )
            ELSE entry
          END
          ORDER BY (entry->>'is_primary')::boolean DESC NULLS LAST
        )
        FROM jsonb_array_elements(videos) AS entry
      ),
      updated_at = now()
    WHERE id = v_product_id
      AND videos IS NOT NULL
      AND jsonb_array_length(videos) > 0;
  END IF;

  -- 3. Atualizar video_import_queue: linked
  UPDATE video_import_queue
  SET
    cloudflare_video_id         = p_cf_stream_uid,
    cloudflare_hls              = v_hls,
    cloudflare_thumbnail        = v_thumbnail,
    cloudflare_embed            = v_embed,
    cloudflare_duration_seconds = p_duration_seconds,
    status                      = 'linked',
    completed_at                = now()
  WHERE id = p_queue_id;

  RETURN jsonb_build_object(
    'ok',              true,
    'youtube_id',      p_youtube_id,
    'cf_stream_uid',   p_cf_stream_uid,
    'cf_subdomain',    v_cf_sub,
    'videos_updated',  v_updated,
    'cache_updated',   (v_product_id IS NOT NULL)
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$function$
;

-- fn_xbz_populate_images_from_site(uuid,boolean)
-- md5(pg_get_functiondef) em producao: fd7ab835688f7e6678f3f9f50f952fcc
CREATE OR REPLACE FUNCTION public.fn_xbz_populate_images_from_site(p_supplier_id uuid DEFAULT 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid, p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '300s'
AS $function$
DECLARE
  v_imgs_inseridas  int := 0;
  v_primary_upd     int := 0;
  v_cache_upd       int := 0;
  v_t0              timestamptz := clock_timestamp();
BEGIN

  WITH produtos AS (
    SELECT DISTINCT ON (spr.product_id)
      spr.product_id, spr.site_data->'imagens' AS imagens, p.name AS nome_produto
    FROM supplier_products_raw spr
    JOIN products p ON p.id = spr.product_id
    WHERE spr.supplier_id = p_supplier_id
      AND spr.site_status = 'processed'
      AND spr.site_data    ? 'imagens'
      AND spr.product_id  IS NOT NULL
      AND (p_force = true OR NOT EXISTS (
          SELECT 1 FROM product_images pi2
          WHERE pi2.product_id = spr.product_id
            AND UPPER(pi2.source_supplier) = 'XBZ'))
    ORDER BY spr.product_id, spr.updated_at DESC
  ),
  imgs_raw AS (
    SELECT
      p.product_id, p.nome_produto,
      img->>'url_origem'                                     AS url_original,
      (img->>'ordem')::int                                   AS ordem,
      'xbz_site_' || substr(md5(img->>'url_origem'), 1, 16) AS cf_id
    FROM produtos p, jsonb_array_elements(p.imagens) img
    WHERE (img->>'url_origem') IS NOT NULL AND length(img->>'url_origem') > 10
  ),
  imgs_classificadas AS (
    SELECT ir.*, cls.image_type_code, cls.image_type_id, cls.detected_suffix,
      CASE WHEN cls.detected_suffix = '-{COR}' THEN
        (regexp_match(
          regexp_replace(regexp_replace(regexp_replace(ir.url_original,'^.*/([^/]+)$','\1'),
            '\.[^.]+$',''), '-[0-9]{8,11}$',''),
          '-([A-Z][A-Z-]*)-[0-9]+$'))[1]
      ELSE NULL END AS cor_no_filename
    FROM imgs_raw ir, LATERAL fn_xbz_classify_image_type(ir.url_original) cls
  ),
  imgs_com_cor AS (
    SELECT ic.*, cv.id AS color_id_resolved
    FROM imgs_classificadas ic
    LEFT JOIN LATERAL (
      SELECT cv2.id FROM color_variations cv2
      WHERE ic.cor_no_filename IS NOT NULL AND (
        UPPER(REPLACE(TRIM(cv2.name),' ','-'))          = UPPER(ic.cor_no_filename)
        OR UPPER(unaccent(REPLACE(TRIM(cv2.name),' ','-'))) = UPPER(ic.cor_no_filename)
        OR UPPER(unaccent(cv2.name))                    = UPPER(REPLACE(ic.cor_no_filename,'-',' '))
      )
      LIMIT 1
    ) cv ON true
  )
  INSERT INTO product_images (
    product_id, cloudflare_image_id, url_cdn, url_original,
    image_type, image_type_id,
    is_primary, applies_to_color, color_id,
    display_order, source_supplier, supplier_code, alt_text, is_active, organization_id
  )
  SELECT
    ic.product_id, ic.cf_id, ic.url_original, ic.url_original,
    ic.image_type_code, ic.image_type_id,
    ic.image_type_code = 'main',
    ic.image_type_code = 'product',
    CASE WHEN ic.image_type_code = 'product' THEN ic.color_id_resolved ELSE NULL END,
    ic.ordem, 'XBZ', 'XBZ',
    left(ic.nome_produto ||
      CASE ic.image_type_code
        WHEN 'main'    THEN ' - imagem principal'
        WHEN 'set'     THEN ' - todas as cores'
        WHEN 'product' THEN ' - ' || COALESCE(REPLACE(ic.cor_no_filename,'-',' '),'cor')
        ELSE                ' - galeria ' || COALESCE(ic.ordem::text,'')
      END, 255),
    true, '5db5aee1-064b-4ef4-9193-345dcd8274ea'
  FROM imgs_com_cor ic
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_imgs_inseridas = ROW_COUNT;

  UPDATE products p SET primary_image_url = pi2.url_cdn, updated_at = now()
  FROM product_images pi2
  WHERE pi2.product_id = p.id AND pi2.image_type = 'main'
    AND UPPER(pi2.source_supplier) = 'XBZ' AND pi2.is_primary = true
    AND (p.primary_image_url IS NULL OR p.primary_image_url = '');
  GET DIAGNOSTICS v_primary_upd = ROW_COUNT;

  UPDATE products p
  SET images = (
    SELECT jsonb_agg(jsonb_build_object(
      'id', pi2.id, 'url', pi2.url_cdn, 'is_primary', pi2.is_primary,
      'image_type', pi2.image_type, 'color_id', pi2.color_id,
      'applies_to_color', pi2.applies_to_color,
      'display_order', pi2.display_order, 'alt_text', pi2.alt_text, 'source', pi2.source_supplier
    ) ORDER BY pi2.display_order)
    FROM product_images pi2 WHERE pi2.product_id = p.id AND pi2.is_active = true
  )
  WHERE p.supplier_id = p_supplier_id
    AND EXISTS (SELECT 1 FROM product_images pi3 WHERE pi3.product_id = p.id AND UPPER(pi3.source_supplier) = 'XBZ');
  GET DIAGNOSTICS v_cache_upd = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true, 'imgs_inseridas', v_imgs_inseridas,
    'primary_url_atualizadas', v_primary_upd, 'cache_products_atualizado', v_cache_upd,
    'segundos', round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2)
  );
END;
$function$
;

-- fn_xbz_populate_videos_from_site(uuid)
-- md5(pg_get_functiondef) em producao: 50489d24dd88620b16cce97dbe101ce5
CREATE OR REPLACE FUNCTION public.fn_xbz_populate_videos_from_site(p_supplier_id uuid DEFAULT 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '60s'
AS $function$
DECLARE
  v_videos_inseridos int := 0;
  v_t0               timestamptz := clock_timestamp();
BEGIN

  WITH videos_site AS (
    SELECT DISTINCT ON (spr.product_id)
      spr.product_id,
      spr.site_data->'video'->>'embed_id'   AS youtube_id,
      spr.site_data->'video'->>'embed_url'   AS embed_url,
      spr.site_data->'video'->>'watch_url'   AS watch_url,
      p.name                                  AS nome_produto
    FROM supplier_products_raw spr
    JOIN products p ON p.id = spr.product_id
    WHERE spr.supplier_id = p_supplier_id
      AND spr.site_status = 'processed'
      AND (spr.site_data->'video'->>'indicador') = 'true'
      AND (spr.site_data->'video'->>'embed_id') IS NOT NULL
      AND spr.product_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM product_videos pv2
        WHERE pv2.product_id = spr.product_id
          AND pv2.source_youtube_id = spr.site_data->'video'->>'embed_id'
      )
    ORDER BY spr.product_id, spr.updated_at DESC
  )
  INSERT INTO product_videos (
    product_id, cloudflare_video_id, url_stream, url_original,
    video_type, is_primary, display_order,
    source_supplier, source_youtube_id,
    title, cloudflare_status, is_active, organization_id
  )
  SELECT
    vs.product_id,
    vs.youtube_id,
    vs.embed_url,
    vs.watch_url,
    'demo', true, 0, 'xbz', vs.youtube_id,
    vs.nome_produto, 'youtube', true,
    '5db5aee1-064b-4ef4-9193-345dcd8274ea'
  FROM videos_site vs;

  GET DIAGNOSTICS v_videos_inseridos = ROW_COUNT;

  -- FIX 2026-06-07: plataforma deriva de cloudflare_status, não hardcoded 'youtube'
  -- Registros já migrados para CF Stream mantêm plataforma='cloudflare_stream'
  UPDATE products p
  SET videos = (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id',           pv2.id,
        'youtube_id',   pv2.source_youtube_id,
        'cf_uid',       CASE WHEN pv2.cloudflare_status = 'ready'
                             THEN pv2.cloudflare_video_id ELSE NULL END,
        'embed_url',    pv2.url_stream,
        'watch_url',    pv2.url_original,
        'is_primary',   pv2.is_primary,
        'title',        pv2.title,
        -- ← FIX: plataforma derivada do cloudflare_status real do registro
        'plataforma',   CASE WHEN pv2.cloudflare_status = 'ready'
                             THEN 'cloudflare_stream'
                             ELSE 'youtube' END
      ) ORDER BY pv2.display_order
    )
    FROM product_videos pv2
    WHERE pv2.product_id = p.id
      AND pv2.is_active  = true
  )
  WHERE p.supplier_id = p_supplier_id
    AND EXISTS (
      SELECT 1 FROM product_videos pv3
      WHERE pv3.product_id = p.id AND pv3.source_supplier = 'xbz'
    );

  RETURN jsonb_build_object(
    'success',           true,
    'videos_inseridos',  v_videos_inseridos,
    'segundos',          round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2)
  );
END;
$function$
;

-- fn_xbz_propagate_site_to_silver()
-- md5(pg_get_functiondef) em producao: c6bf5e3f3b35de9a10bbe1dc40d44164
CREATE OR REPLACE FUNCTION public.fn_xbz_propagate_site_to_silver()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_ref_pai  text;
    v_cats     jsonb;
    v_cores    jsonb;
    v_relac    jsonb;
BEGIN
    IF NEW.supplier_id != 'd6718a29-e954-4c1b-bd84-03ea24884900' THEN RETURN NEW; END IF;
    IF NEW.site_status != 'processed'  THEN RETURN NEW; END IF;
    IF OLD.site_status = 'processed'   THEN RETURN NEW; END IF;

    v_ref_pai := split_part(NEW.supplier_reference, '-', 1);

    -- ── SUPPLIER_CATEGORIES ──────────────────────────────────────
    IF jsonb_array_length(COALESCE(NEW.site_data->'categorias','[]')) > 0 THEN
        SELECT jsonb_agg(jsonb_build_object(
            'nome',  elem.value->>'nome',
            'path',  elem.value->>'path',
            'nivel', (elem.value->>'nivel')::int,
            'url',   elem.value->>'url'))
        INTO v_cats
        FROM jsonb_array_elements(NEW.site_data->'categorias') AS elem
        WHERE (elem.value->>'nome') IS NOT NULL;
    END IF;

    -- ── COLORS (staging) ─────────────────────────────────────────
    IF jsonb_array_length(COALESCE(NEW.site_data->'cores','[]')) > 0 THEN
        v_cores := NEW.site_data->'cores';
    END IF;

    -- ── RELATED REFERENCES ───────────────────────────────────────
    IF jsonb_array_length(COALESCE(NEW.site_data->'relacionados','[]')) > 0 THEN
        SELECT jsonb_agg(r.value->>'codigo')
        INTO v_relac
        FROM jsonb_array_elements(NEW.site_data->'relacionados') AS r
        WHERE (r.value->>'codigo') IS NOT NULL;
    END IF;

    -- ── UPDATE SILVER ────────────────────────────────────────────
    UPDATE produtos_padronizacao pp
    SET
        supplier_categories   = COALESCE(pp.supplier_categories, v_cats),
        supplier_type         = COALESCE(pp.supplier_type,
            (SELECT c->>'nome' FROM jsonb_array_elements(v_cats) c
             WHERE (c->>'nivel')::int=1 LIMIT 1)),
        supplier_type_code    = COALESCE(pp.supplier_type_code,
            (SELECT c->>'path' FROM jsonb_array_elements(v_cats) c
             WHERE (c->>'nivel')::int=1 LIMIT 1)),
        supplier_subtype      = COALESCE(pp.supplier_subtype,
            (SELECT c->>'nome' FROM jsonb_array_elements(v_cats) c
             WHERE (c->>'nivel')::int=2 LIMIT 1)),
        supplier_subtype_code = COALESCE(pp.supplier_subtype_code,
            (SELECT c->>'path' FROM jsonb_array_elements(v_cats) c
             WHERE (c->>'nivel')::int=2 LIMIT 1)),
        colors                = COALESCE(pp.colors, v_cores),
        related_references    = COALESCE(pp.related_references, v_relac),
        materials             = COALESCE(pp.materials,
                                    fn_xbz_derive_materials(pp.name, pp.supplier_subtype)),
        updated_at = now()
    WHERE pp.supplier_id = NEW.supplier_id
      AND pp.supplier_reference = v_ref_pai
      AND (pp.supplier_categories IS NULL
           OR pp.colors IS NULL
           OR pp.related_references IS NULL
           OR pp.materials IS NULL);

    RETURN NEW;
END;
$function$
;

-- fn_xbz_site_enqueue(integer,integer,text)
-- md5(pg_get_functiondef) em producao: dcee674fb76ca20ebf5bc2c1a699976d
CREATE OR REPLACE FUNCTION public.fn_xbz_site_enqueue(p_limit integer DEFAULT 5, p_stale_days integer DEFAULT 7, p_api_key text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault', 'extensions'
AS $function$
DECLARE
  v_sup uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  rec   record;
  v_req bigint;
  v_n   int  := 0;
  v_hdr jsonb;
BEGIN
  -- Chave Jina: usa a passada; senão, lê do Vault; senão, free tier
  IF p_api_key IS NULL OR p_api_key = '' THEN
    BEGIN
      SELECT decrypted_secret INTO p_api_key
      FROM vault.decrypted_secrets WHERE name = 'jina_api_key' LIMIT 1;
    EXCEPTION WHEN OTHERS THEN p_api_key := NULL;
    END;
  END IF;

  -- Watchdog: destrava 'processing' parado > 30 min
  UPDATE supplier_products_raw
    SET site_status = 'pending', site_fetch_req_id = NULL
    WHERE supplier_id = v_sup
      AND site_status = 'processing'
      AND COALESCE(site_enqueued_at, now() - interval '1 hour') < now() - interval '30 min';

  v_hdr := jsonb_build_object('Accept', 'text/html', 'X-Return-Format', 'html');
  IF p_api_key IS NOT NULL AND p_api_key <> '' THEN
    v_hdr := v_hdr || jsonb_build_object('Authorization', 'Bearer ' || p_api_key);
  END IF;

  FOR rec IN
    SELECT raw_data->>'CodigoAmigavel' AS codigo,
           'https://www.xbzbrindes.com.br/'
             || regexp_replace(raw_data->>'CodigoAmigavel', '[^A-Za-z0-9-]', '', 'g') AS url
    FROM supplier_products_raw
    WHERE supplier_id = v_sup
      AND raw_data->>'CodigoAmigavel' IS NOT NULL
    GROUP BY 1, 2
    HAVING NOT bool_or(site_status = 'processing')
       AND bool_or(
             site_status = 'pending'
             OR (site_status = 'failed'    AND COALESCE(site_attempts, 0) < 5)
             OR (site_status = 'processed' AND site_scraped_at < now() - make_interval(days => p_stale_days))
           )
    ORDER BY 1
    LIMIT p_limit
  LOOP
    SELECT net.http_get(
      'https://r.jina.ai/' || rec.url,
      headers             := v_hdr,
      timeout_milliseconds := 45000
    ) INTO v_req;

    UPDATE supplier_products_raw
      SET site_status      = 'processing',
          site_fetch_req_id = v_req,
          site_source_url  = rec.url,
          site_enqueued_at = now(),
          -- ▼ NOVO: rastreabilidade da fonte de scraping
          source_channel   = 'site_scraping',
          source_endpoint  = 'r.jina.ai/xbzbrindes.com.br'
      WHERE supplier_id = v_sup
        AND raw_data->>'CodigoAmigavel' = rec.codigo;

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$function$
;

-- fn_xbz_stock_fast_sync_v2(uuid,jsonb)
-- md5(pg_get_functiondef) em producao: e5ca3d4ceb10dcb665478a8993644a5d
CREATE OR REPLACE FUNCTION public.fn_xbz_stock_fast_sync_v2(p_supplier_id uuid, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '60s'
AS $function$
DECLARE
  v_vss_updated      int := 0;
  v_variants_updated int := 0;
  v_t0               timestamptz := clock_timestamp();
BEGIN
  -- UPDATE 1: variant_supplier_sources
  -- JOIN direto: F2.CodigoComposto → vss.supplier_sku (1 nível, index disponível)
  WITH f2_data AS (
    SELECT
      item->>'CodigoComposto' AS sku,
      GREATEST(0, (item->>'QuantidadeDisponivel')::numeric) AS qty,
      COALESCE(NULLIF((item->>'PrecoVenda')::numeric, 0), NULL) AS preco
    FROM jsonb_array_elements(p_items) item
    WHERE (item->>'CodigoComposto') IS NOT NULL
      AND (item->>'QuantidadeDisponivel') IS NOT NULL
  )
  UPDATE variant_supplier_sources vss
  SET
    quantity             = f2.qty,
    stock_main_warehouse = f2.qty,
    cost_price           = COALESCE(f2.preco, vss.cost_price),
    last_synced_at       = now()
  FROM f2_data f2
  WHERE vss.supplier_sku = f2.sku
    AND vss.supplier_id  = p_supplier_id;

  GET DIAGNOSTICS v_vss_updated = ROW_COUNT;

  -- UPDATE 2: product_variants
  -- stock_quantity = soma dos estoques das variantes do mesmo pai
  WITH f2_parent AS (
    SELECT
      item->>'CodigoAmigavel' AS parent_ref,
      SUM(GREATEST(0, (item->>'QuantidadeDisponivel')::numeric)) AS total_qty
    FROM jsonb_array_elements(p_items) item
    WHERE (item->>'CodigoAmigavel') IS NOT NULL
      AND (item->>'QuantidadeDisponivel') IS NOT NULL
    GROUP BY item->>'CodigoAmigavel'
  )
  UPDATE product_variants pv
  SET
    stock_quantity        = f2p.total_qty,
    last_sync_at          = now(),
    last_sync_supplier_id = p_supplier_id
  FROM f2_parent f2p
  JOIN supplier_products_raw spr
    ON spr.supplier_reference = f2p.parent_ref
   AND spr.supplier_id        = p_supplier_id
  WHERE pv.id = spr.product_id
    AND spr.product_id IS NOT NULL;

  GET DIAGNOSTICS v_variants_updated = ROW_COUNT;

  RETURN jsonb_build_object(
    'success',          true,
    'supplier_id',      p_supplier_id,
    'vss_updated',      v_vss_updated,
    'variants_updated', v_variants_updated,
    'segundos',         round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2),
    'ts',               now()
  );
END;
$function$
;

-- fn_xbz_stock_fast_sync(uuid)
-- md5(pg_get_functiondef) em producao: f43ba9aa67e2fe385d6fe9623f8613ce
CREATE OR REPLACE FUNCTION public.fn_xbz_stock_fast_sync(p_supplier_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_variants_updated int := 0;
  v_vss_updated      int := 0;
  v_t0               timestamptz := clock_timestamp();
BEGIN
  -- UPDATE 1: product_variants (gold layer principal)
  -- JOIN: supplier_products_raw → produtos_padronizacao_variantes → product_variants
  UPDATE product_variants pv
  SET
    stock_quantity       = (spr.raw_data->>'QuantidadeDisponivel')::numeric,
    last_sync_at         = now(),
    last_sync_supplier_id = p_supplier_id
  FROM supplier_products_raw spr
  JOIN produtos_padronizacao_variantes ppv
    ON ppv.raw_id = spr.id
  WHERE spr.supplier_id  = p_supplier_id
    AND ppv.variant_id   = pv.id
    AND ppv.variant_id   IS NOT NULL
    AND spr.raw_data     ? 'QuantidadeDisponivel'
    AND (spr.raw_data->>'QuantidadeDisponivel') IS NOT NULL;

  GET DIAGNOSTICS v_variants_updated = ROW_COUNT;

  -- UPDATE 2: variant_supplier_sources (stock + custo por fornecedor)
  UPDATE variant_supplier_sources vss
  SET
    quantity             = (spr.raw_data->>'QuantidadeDisponivel')::numeric,
    stock_main_warehouse = (spr.raw_data->>'QuantidadeDisponivel')::numeric,
    cost_price           = COALESCE(
                             NULLIF((spr.raw_data->>'PrecoVenda')::numeric, 0),
                             vss.cost_price
                           ),
    last_synced_at       = now()
  FROM supplier_products_raw spr
  JOIN produtos_padronizacao_variantes ppv
    ON ppv.raw_id = spr.id
  WHERE spr.supplier_id  = p_supplier_id
    AND vss.variant_id   = ppv.variant_id
    AND vss.supplier_id  = p_supplier_id
    AND ppv.variant_id   IS NOT NULL
    AND spr.raw_data     ? 'QuantidadeDisponivel'
    AND (spr.raw_data->>'QuantidadeDisponivel') IS NOT NULL;

  GET DIAGNOSTICS v_vss_updated = ROW_COUNT;

  RETURN jsonb_build_object(
    'success',           true,
    'supplier_id',       p_supplier_id,
    'variants_updated',  v_variants_updated,
    'vss_updated',       v_vss_updated,
    'segundos',          round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2),
    'ts',                now()
  );
END;
$function$
;

-- fn_xbz_to_silver(uuid)
-- md5(pg_get_functiondef) em producao: 82721c1e43dc36a9c73b47c574d6b0eb
CREATE OR REPLACE FUNCTION public.fn_xbz_to_silver(p_bronze_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  -- ╔══════════════════════════════════════════════════════════════════════╗
  -- ║  DEPRECADA 2026-06 — NÃO CHAMAR DIRETAMENTE                         ║
  -- ║                                                                      ║
  -- ║  Escrevia em silver_products / silver_variants (Família B),          ║
  -- ║  tabelas DROPADAS. Qualquer execução real geraria:                    ║
  -- ║    ERROR 42P01: relation "silver_products" does not exist             ║
  -- ║                                                                      ║
  -- ║  PIPELINE CANÔNICO XBZ (use este):                                   ║
  -- ║  API  → fn_standardize_raw  → produtos_padronizacao (Família A)      ║
  -- ║  SITE → fn_site_to_silver_all → produtos_site_padronizacao (DE→PARA) ║
  -- ║       → fn_site_flag_divergent (guarda integridade)                  ║
  -- ║       → fn_site_promote_to_gold → product_properties / relationships  ║
  -- ║                                                                      ║
  -- ║  Orquestrador automático: fn_xbz_site_tick (cron jobid=56, */2 min) ║
  -- ║  Normalização: fn_sanitize_text (site) · fn_normalize_ncm (API)      ║
  -- ╚══════════════════════════════════════════════════════════════════════╝
  RAISE WARNING '[fn_xbz_to_silver] DEPRECADA 2026-06 — use fn_standardize_raw (API) ou fn_site_to_silver_all (site). Bronze ID ignorado: %', p_bronze_id;
  RETURN jsonb_build_object(
    'deprecated', true,
    'versao',     '2026-06',
    'motivo',     'Tabelas silver_products/silver_variants dropadas. Família B encerrada.',
    'pipeline_api',  'fn_standardize_raw → produtos_padronizacao → fn_promote_padronizacao',
    'pipeline_site', 'fn_site_to_silver_all → fn_site_flag_divergent → fn_site_promote_to_gold',
    'orquestrador',  'fn_xbz_site_tick (cron */2 min)',
    'bronze_id_ignorado', p_bronze_id,
    'ran_at', now()
  );
END $function$
;

-- generate_product_jsonld(uuid,text)
-- md5(pg_get_functiondef) em producao: b8cd7d311eb8382edfa805a4932d7976
CREATE OR REPLACE FUNCTION public.generate_product_jsonld(p_product_id uuid, p_base_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product RECORD;
  v_category_name TEXT;
  v_images JSONB;
  v_faqs JSONB;
  v_schema JSONB;
BEGIN
  SELECT * INTO v_product FROM products WHERE id = p_product_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT name INTO v_category_name FROM categories
  WHERE id = COALESCE(v_product.main_category_id, v_product.category_id);

  SELECT COALESCE(jsonb_agg(url_cdn ORDER BY display_order),'[]'::jsonb) INTO v_images
  FROM product_images WHERE product_id=p_product_id AND is_active=true AND url_cdn IS NOT NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    '@type','Question','name',question,
    'acceptedAnswer',jsonb_build_object('@type','Answer','text',answer)
  ) ORDER BY display_order),'[]'::jsonb)
  INTO v_faqs FROM product_faqs WHERE product_id=p_product_id AND is_active=true;

  v_schema := jsonb_build_object(
    '@context','https://schema.org','@type','Product',
    'name',v_product.name,
    'description',COALESCE(v_product.description,v_product.short_description,v_product.name),
    'image',v_images,
    'brand',jsonb_build_object('@type','Brand','name',COALESCE(v_product.brand,'Promo Brindes')),
    'category',v_category_name,
    'url',p_base_url||'/produto/'||COALESCE(v_product.slug,v_product.id::TEXT),
    'offers',jsonb_build_object(
      '@type','Offer','priceCurrency','BRL',
      'price',COALESCE(v_product.sale_price,v_product.cost_price,0),
      'availability',CASE WHEN COALESCE(v_product.stock_quantity,0)>0
        THEN 'https://schema.org/InStock' ELSE 'https://schema.org/OutOfStock' END,
      'seller',jsonb_build_object('@type','Organization','name','Promo Brindes')
    )
  );

  -- SKU (existe em products)
  IF v_product.sku IS NOT NULL THEN
    v_schema := v_schema || jsonb_build_object('sku', v_product.sku);
  END IF;
  -- NOTA: gtin/ean não existem em products — removidos

  IF jsonb_array_length(v_faqs) > 0 THEN
    v_schema := v_schema || jsonb_build_object('mainEntity', v_faqs);
  END IF;

  RETURN v_schema;
END;
$function$
;

-- get_active_novelties(character varying,integer,integer,boolean)
-- md5(pg_get_functiondef) em producao: 45a4610b2694eaf84a2e6d74a3f58091
CREATE OR REPLACE FUNCTION public.get_active_novelties(p_supplier_code character varying DEFAULT NULL::character varying, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0, p_only_highlighted boolean DEFAULT false)
 RETURNS TABLE(novelty_id uuid, product_id uuid, product_name text, product_sku text, supplier_code character varying, supplier_product_code character varying, detected_at timestamp with time zone, expires_at timestamp with time zone, days_remaining integer, is_highlighted boolean)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        n.id AS novelty_id,
        n.product_id,
        p.name AS product_name,
        p.sku AS product_sku,
        n.supplier_code,
        n.supplier_product_code,
        n.detected_at,
        n.expires_at,
        EXTRACT(DAY FROM (n.expires_at - NOW()))::INTEGER AS days_remaining,
        n.is_highlighted
    FROM public.product_novelties n
    JOIN public.products p ON n.product_id = p.id
    WHERE n.is_active = true
      AND n.expires_at > NOW()
      AND (p_supplier_code IS NULL OR n.supplier_code = p_supplier_code)
      AND (p_only_highlighted = false OR n.is_highlighted = true)
    ORDER BY n.detected_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$function$
;

-- get_product_variants_with_prices(uuid,integer)
-- md5(pg_get_functiondef) em producao: a76a22f627823d81b8f9d7182a8ad43f
CREATE OR REPLACE FUNCTION public.get_product_variants_with_prices(p_product_id uuid, p_quantity integer DEFAULT 1)
 RETURNS TABLE(id uuid, sku text, sku_promo text, color_name text, color_hex text, size_value text, capacity text, calculated_price numeric, stock_quantity integer, is_active boolean, next_quantity_1 integer, next_date_1 date, next_quantity_2 integer, next_date_2 date, next_quantity_3 integer, next_date_3 date, has_upcoming_restock boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
    RETURN QUERY
    SELECT pv.id,
           pv.sku::TEXT,
           pv.sku_promo::TEXT,
           cv.name::TEXT,
           cv.hex_code::TEXT,
           vv.value::TEXT,
           pv.capacity_ml::TEXT,
           get_variant_price(pv.id, p_quantity),
           pv.stock_quantity,
           pv.is_active,
           CASE WHEN pv.next_date_1 > CURRENT_DATE THEN pv.next_quantity_1 ELSE NULL END,
           CASE WHEN pv.next_date_1 > CURRENT_DATE THEN pv.next_date_1     ELSE NULL END,
           CASE WHEN pv.next_date_2 > CURRENT_DATE THEN pv.next_quantity_2 ELSE NULL END,
           CASE WHEN pv.next_date_2 > CURRENT_DATE THEN pv.next_date_2     ELSE NULL END,
           CASE WHEN pv.next_date_3 > CURRENT_DATE THEN pv.next_quantity_3 ELSE NULL END,
           CASE WHEN pv.next_date_3 > CURRENT_DATE THEN pv.next_date_3     ELSE NULL END,
           COALESCE(pv.next_date_1 IS NOT NULL AND pv.next_date_1 > CURRENT_DATE, false)
    FROM product_variants pv
    LEFT JOIN color_variations cv ON pv.color_id = cv.id
    LEFT JOIN variation_values vv ON pv.size_id = vv.id
    WHERE pv.product_id = p_product_id
    ORDER BY cv.name, vv.value;
END;
$function$
;

-- get_trending_products(integer,integer,character varying)
-- md5(pg_get_functiondef) em producao: 2168e12152300576afa4f5d2bf2b30ba
CREATE OR REPLACE FUNCTION public.get_trending_products(p_limit integer DEFAULT 10, p_days integer DEFAULT 7, p_category_slug character varying DEFAULT NULL::character varying)
 RETURNS TABLE(id uuid, sku character varying, name character varying, slug character varying, primary_image text, min_price numeric, total_views bigint, recent_views bigint, trend_score numeric, stock_available integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH product_prices AS (
  -- Cadeia de preço segura: VSS tier1 → sale_price → suggested_price → 0
  SELECT
    p.id AS product_id,
    COALESCE(
      NULLIF(MIN(vss.cost_price_1), 0),
      NULLIF(p.sale_price, 0),
      NULLIF(p.suggested_price, 0),
      0
    ) AS min_price
  FROM products p
  LEFT JOIN product_variants pv  ON pv.product_id = p.id  AND pv.is_active = true
  LEFT JOIN variant_supplier_sources vss ON vss.variant_id = pv.id AND vss.is_active = true
  WHERE p.is_active = true AND p.deleted_at IS NULL
  GROUP BY p.id, p.sale_price, p.suggested_price
),
product_stock AS (
  SELECT
    pv.product_id,
    COALESCE(SUM(pv.stock_quantity), 0)::integer AS stock_available
  FROM product_variants pv
  GROUP BY pv.product_id
),
product_view_stats AS (
  SELECT
    pviews.product_id::uuid   AS product_id,
    COUNT(*)                  AS total_views,
    COUNT(*) FILTER(
      WHERE pviews.created_at >= NOW() - (p_days || ' days')::interval
    )                         AS recent_views,
    COUNT(*) FILTER(
      WHERE pviews.created_at >= NOW() - (p_days * 2 || ' days')::interval
        AND pviews.created_at <  NOW() - (p_days || ' days')::interval
    )                         AS prev_views
  FROM product_views pviews
  GROUP BY pviews.product_id
)
SELECT
  p.id,
  p.sku::varchar,
  p.name::varchar,
  p.slug::varchar,
  p.primary_image_url AS primary_image,
  COALESCE(pp.min_price, 0)                               AS min_price,
  COALESCE(pvs.total_views, 0)::bigint                    AS total_views,
  COALESCE(pvs.recent_views, 0)::bigint                   AS recent_views,
  -- Trend Score: 1.5× recent + 0.5× previous window
  (COALESCE(pvs.recent_views, 0) * 1.5 +
   COALESCE(pvs.prev_views,   0) * 0.5)::numeric          AS trend_score,
  COALESCE(ps.stock_available, 0)                         AS stock_available
FROM products p
JOIN product_prices pp ON pp.product_id = p.id
LEFT JOIN product_stock ps      ON ps.product_id = p.id
LEFT JOIN product_view_stats pvs ON pvs.product_id = p.id
WHERE
  p.is_active  = true
  AND p.deleted_at IS NULL
  AND (
    p_category_slug IS NULL
    OR EXISTS (
      SELECT 1
      FROM product_category_assignments pca
      JOIN categories c ON c.id = pca.category_id
      WHERE pca.product_id = p.id AND c.slug = p_category_slug
    )
  )
ORDER BY trend_score DESC, recent_views DESC
LIMIT p_limit;
$function$
;

-- insert_supplier_product_raw(uuid,text,jsonb,uuid)
-- md5(pg_get_functiondef) em producao: 839d279de5f13177566e97d476bae85e
CREATE OR REPLACE FUNCTION public.insert_supplier_product_raw(p_supplier_id uuid, p_supplier_reference text, p_raw_data jsonb, p_import_batch_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_id           UUID;
    v_supplier_sku TEXT;
BEGIN
    -- Auto-extrair supplier_sku: raw_data.'Sku' > raw_data.'sku' > supplier_reference
    v_supplier_sku := COALESCE(
        NULLIF(p_raw_data->>'Sku', ''),
        NULLIF(p_raw_data->>'sku', ''),
        NULLIF(p_supplier_reference, '')
    );

    INSERT INTO supplier_products_raw (
        id, supplier_id, supplier_reference, supplier_sku, raw_data, import_batch_id,
        imported_at, created_at, updated_at)
    VALUES (
        gen_random_uuid(), p_supplier_id, p_supplier_reference, v_supplier_sku,
        p_raw_data, p_import_batch_id, NOW(), NOW(), NOW())
    ON CONFLICT (supplier_id, supplier_reference) DO UPDATE SET
        raw_data        = EXCLUDED.raw_data,
        supplier_sku    = EXCLUDED.supplier_sku,
        import_batch_id = EXCLUDED.import_batch_id,
        imported_at     = NOW(),
        status          = CASE
                            WHEN supplier_products_raw.content_hash IS DISTINCT FROM EXCLUDED.content_hash
                            THEN 'pending'::supplier_raw_status
                            ELSE supplier_products_raw.status
                          END,
        updated_at      = NOW()
    RETURNING id INTO v_id;
    RETURN v_id;
END $function$
;

-- search_products_fulltext(text,integer,integer,text,boolean,numeric,numeric)
-- md5(pg_get_functiondef) em producao: 59c65384452ff08b2ace79bfa0a31606
CREATE OR REPLACE FUNCTION public.search_products_fulltext(p_search_term text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_category_slug text DEFAULT NULL::text, p_only_in_stock boolean DEFAULT false, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric)
 RETURNS TABLE(ps_id uuid, ps_sku character varying, ps_name character varying, ps_slug character varying, ps_description text, ps_category_name character varying, ps_min_price numeric, ps_image_url text, ps_total_stock integer, ps_relevance numeric, ps_match_highlights text)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_search_normalized TEXT;
  v_tsquery           tsquery;
  v_category_id       uuid;
BEGIN
  IF p_search_term IS NULL OR length(trim(p_search_term)) = 0 THEN
    RETURN;
  END IF;

  v_search_normalized := lower(unaccent(trim(p_search_term)));

  BEGIN
    v_tsquery := websearch_to_tsquery('portuguese', unaccent(trim(p_search_term)));
  EXCEPTION WHEN OTHERS THEN
    v_tsquery := NULL;
  END;

  -- Resolver category_id uma única vez fora do loop
  IF p_category_slug IS NOT NULL THEN
    SELECT id INTO v_category_id FROM categories WHERE slug = p_category_slug LIMIT 1;
  END IF;

  PERFORM set_config('pg_trgm.similarity_threshold', '0.2', true);

  RETURN QUERY
  WITH variant_stock AS (
    -- Pré-agregar: 1 hash join global em vez de N lateral lookups
    SELECT pv.product_id, COALESCE(SUM(pv.stock_quantity), 0)::INT AS total_stock
    FROM product_variants pv
    WHERE pv.is_active = true
    GROUP BY pv.product_id
  )
  SELECT
    p.id,
    p.sku::VARCHAR,
    p.name::VARCHAR,
    p.slug::VARCHAR,
    p.description,
    c.name::VARCHAR,
    p.sale_price,
    p.primary_image_url,
    COALESCE(vs.total_stock, 0)::INT,
    (
      CASE WHEN v_tsquery IS NOT NULL AND p.search_vector @@ v_tsquery
           THEN ts_rank_cd(p.search_vector, v_tsquery, 32) * 2.0
           ELSE 0
      END +
      word_similarity(v_search_normalized, lower(unaccent(p.name))) * 1.0 +
      CASE WHEN lower(p.sku) LIKE '%' || v_search_normalized || '%' THEN 0.8 ELSE 0 END +
      CASE WHEN COALESCE(vs.total_stock, 0) > 0 THEN 0.3 ELSE 0 END
    )::NUMERIC,
    CASE
      WHEN v_tsquery IS NOT NULL AND p.search_vector @@ v_tsquery THEN 'fulltext'
      WHEN word_similarity(v_search_normalized, lower(unaccent(p.name))) > 0.3 THEN 'nome'
      WHEN lower(p.sku) LIKE '%' || v_search_normalized || '%' THEN 'sku'
      ELSE 'parcial'
    END
  FROM products p
  LEFT JOIN product_category_assignments pca ON pca.product_id = p.id AND pca.is_primary = true
  LEFT JOIN categories c ON c.id = pca.category_id
  LEFT JOIN variant_stock vs ON vs.product_id = p.id
  WHERE
    p.is_active = true
    AND p.is_deleted IS NOT TRUE
    AND p.sale_price IS NOT NULL
    AND (
      (v_tsquery IS NOT NULL AND p.search_vector @@ v_tsquery)
      OR p.name % v_search_normalized
      OR lower(p.sku) LIKE '%' || v_search_normalized || '%'
    )
    AND (p_category_slug IS NULL OR pca.category_id = v_category_id)
    AND (NOT p_only_in_stock OR COALESCE(vs.total_stock, 0) > 0)
    AND (p_min_price IS NULL OR p.sale_price >= p_min_price)
    AND (p_max_price IS NULL OR p.sale_price <= p_max_price)
  ORDER BY 10 DESC, COALESCE(vs.total_stock, 0) DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$
;

-- sincronizar_estoque_spot(jsonb,uuid)
-- md5(pg_get_functiondef) em producao: 00d28dcd83529e6220ec6a1ca44fbed3
CREATE OR REPLACE FUNCTION public.sincronizar_estoque_spot(p_stock_data jsonb, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_item JSONB;
    v_sku VARCHAR;
    v_quantity INTEGER;
    v_variant_id UUID;
    v_stock_before INTEGER;
    v_processed INTEGER := 0;
    v_updated INTEGER := 0;
    v_errors INTEGER := 0;
    v_not_found INTEGER := 0;
    v_error_list JSONB := '[]'::jsonb;
BEGIN
    IF p_stock_data IS NULL OR jsonb_array_length(p_stock_data) = 0 THEN
        RETURN json_build_object('success', false, 'error', 'Dados de estoque vazios ou inválidos');
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_stock_data)
    LOOP
        v_processed := v_processed + 1;
        v_sku := v_item->>'sku';
        v_quantity := (v_item->>'quantity')::INTEGER;
        IF v_sku IS NULL OR v_sku = '' THEN
            v_errors := v_errors + 1;
            v_error_list := v_error_list || jsonb_build_object('index', v_processed, 'error', 'SKU vazio ou nulo');
            CONTINUE;
        END IF;
        SELECT id, COALESCE(stock_quantity, 0) INTO v_variant_id, v_stock_before FROM product_variants WHERE sku = v_sku;
        IF v_variant_id IS NULL THEN
            v_not_found := v_not_found + 1;
            v_error_list := v_error_list || jsonb_build_object('sku', v_sku, 'error', 'Variante não encontrada');
            CONTINUE;
        END IF;
        IF v_stock_before != v_quantity THEN
            INSERT INTO archive.stock_movements (id, variant_id, movement_type, quantity, stock_before, stock_after, reference_type, notes, created_by, created_at)
            VALUES (gen_random_uuid(), v_variant_id,
                    CASE WHEN v_quantity > v_stock_before THEN 'ENTRADA' ELSE 'SAIDA' END,
                    v_quantity - v_stock_before, v_stock_before, v_quantity, 'SYNC_SPOT',
                    format('Sincronização automática SPOT. Anterior: %s, Novo: %s', v_stock_before, v_quantity), p_user_id, NOW());
            UPDATE product_variants SET stock_quantity = v_quantity, updated_at = NOW() WHERE id = v_variant_id;
            v_updated := v_updated + 1;
        END IF;
    END LOOP;
    RETURN json_build_object('success', true, 'processed', v_processed, 'updated', v_updated,
                             'unchanged', v_processed - v_updated - v_errors - v_not_found,
                             'not_found', v_not_found, 'errors', v_errors, 'error_details', v_error_list);
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM, 'processed', v_processed);
END;
$function$
;

-- soft_delete_product(uuid)
-- md5(pg_get_functiondef) em producao: 5b76c76bbac2add66077e54b0f914688
CREATE OR REPLACE FUNCTION public.soft_delete_product(p_product_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_auth_id uuid;
BEGIN
  -- Criar token de autorização one-shot
  INSERT INTO product_deactivation_tokens(product_id,authorized_by)
  VALUES(p_product_id,auth.uid())
  RETURNING id INTO v_auth_id;

  UPDATE products SET is_deleted=true, deleted_at=NOW(), is_active=false, updated_at=NOW()
  WHERE id=p_product_id;

  DELETE FROM product_deactivation_tokens WHERE id=v_auth_id;
  RETURN FOUND;
END;
$function$
;

