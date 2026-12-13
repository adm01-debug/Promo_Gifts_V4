-- Rollback: 20261220191000_medallion_1_1_promote_variants_campos_perdidos_e_colisao_sku
-- 1) devolve public.fn_promote_variants_of_parent(uuid,text) ao corpo anterior (md5 f00869f0b5dc1a265805483aa877101e); dono, ACL e search_path não mudam.
-- 2) devolve a variant_supplier_sources as colunas que o backfill preencheu (e price_updated_at), a partir de public._bkp_pvp_vss_20261213 (linhas bkp_op='update';
--    updated_at é regravado pelo gatilho e não volta). Só grava onde o valor difere do backup (2ª execução = 0 linhas).
--    As VSS CRIADAS pelo backfill (bkp_op='insert') NÃO são removidas: são dado válido vindo da Prata e nada de DELETE em dado de produto,
--    nem em rollback. Para listá-las:
--      SELECT b.id, b.variant_id, b.supplier_id, b.bkp_at FROM public._bkp_pvp_vss_20261213 b WHERE b.bkp_op = 'insert';
--    LIMITE: as colunas restauradas voltam ao valor do backup mesmo se a rotina de estoque as tiver regravado depois do apply
--    (janelas next_*); rodar o rollback logo depois do apply.
-- 3) devolve a product_variants as janelas next_* de public._bkp_pvp_pv_20261213; trg_zzz_sync_next_entry_cols refaz next_entry_*.
-- 4) devolve products.color_swatches de public._bkp_pvp_products_20261213.
-- As três tabelas de backup NÃO são apagadas (registro).

DO $guard$
DECLARE v_md5 text := md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure));
BEGIN
  IF v_md5 NOT IN ('f00869f0b5dc1a265805483aa877101e', '6c85c3952bc9113663dbe85149488ace') THEN
    RAISE EXCEPTION 'rollback 1.1: fn_promote_variants_of_parent tem md5 % (esperado 6c85c3952bc9113663dbe85149488ace ou f00869f0b5dc1a265805483aa877101e); outra mudança entrou depois, reler antes de reverter', v_md5;
  END IF;
END
$guard$;

DROP TABLE IF EXISTS pg_temp._pvp_acl_antes;
CREATE TEMP TABLE _pvp_acl_antes AS
SELECT pg_get_userbyid(p.proowner) AS dono, p.proacl::text AS acl
  FROM pg_proc p WHERE p.oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure;

CREATE OR REPLACE FUNCTION public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_pid uuid; v_org uuid; pv RECORD; v_vid uuid; v_count int := 0; v_attrs jsonb;
  v_existing_pid uuid;
BEGIN
  PERFORM set_config('app.write_source','pipeline',true);
  SELECT id, organization_id INTO v_pid, v_org FROM public.products
  WHERE supplier_id=p_supplier_id AND supplier_reference=p_parent_reference;
  IF v_pid IS NULL THEN RETURN jsonb_build_object('success',false,'error','produto_pai_nao_promovido','parent',p_parent_reference); END IF;

  FOR pv IN
    SELECT * FROM public.produtos_padronizacao_variantes
    WHERE supplier_id=p_supplier_id AND parent_reference=p_parent_reference AND status='standardized'
  LOOP
    -- M2 2026-06-11: tamanho entra nos attributes (jsonb_strip_nulls ignora NULL)
    v_attrs := jsonb_strip_nulls(jsonb_build_object('cor', pv.color_name, 'codigo_cor', pv.color_code, 'hex', pv.color_hex, 'tamanho', pv.size_code));

    SELECT id, product_id INTO v_vid, v_existing_pid FROM public.product_variants WHERE sku = pv.sku;
    IF v_vid IS NULL THEN
      SELECT id, product_id INTO v_vid, v_existing_pid FROM public.product_variants
      WHERE product_id=v_pid AND supplier_sku=pv.supplier_sku;
    END IF;

    IF v_vid IS NULL THEN
      INSERT INTO public.product_variants (product_id, sku, supplier_sku, name, attributes, color_name, color_code, color_hex, color_id, stock_quantity, is_active, last_sync_at, last_sync_supplier_id,
                                           size_code, size_length_cm, size_width_cm, capacity_ml)
      VALUES (v_pid, pv.sku, pv.supplier_sku, COALESCE(pv.color_name, pv.sku), v_attrs,
              pv.color_name, pv.color_code, pv.color_hex, pv.color_id,
              COALESCE(pv.stock_quantity,0), COALESCE(pv.is_active,true), now(), p_supplier_id,
              pv.size_code, pv.size_length_cm, pv.size_width_cm, pv.capacity_ml)
      ON CONFLICT (sku) DO UPDATE SET
        supplier_sku = EXCLUDED.supplier_sku,
        attributes   = COALESCE(public.product_variants.attributes,'{}'::jsonb) || EXCLUDED.attributes,
        color_name   = COALESCE(EXCLUDED.color_name, public.product_variants.color_name),
        color_code   = COALESCE(EXCLUDED.color_code, public.product_variants.color_code),
        color_hex    = COALESCE(EXCLUDED.color_hex, public.product_variants.color_hex),
        color_id     = COALESCE(EXCLUDED.color_id, public.product_variants.color_id),
        stock_quantity = CASE WHEN public.product_variants.is_active
                              THEN COALESCE(EXCLUDED.stock_quantity, public.product_variants.stock_quantity)
                              ELSE 0 END,
        size_code      = COALESCE(EXCLUDED.size_code, public.product_variants.size_code),
        size_length_cm = COALESCE(EXCLUDED.size_length_cm, public.product_variants.size_length_cm),
        size_width_cm  = COALESCE(EXCLUDED.size_width_cm, public.product_variants.size_width_cm),
        capacity_ml    = COALESCE(EXCLUDED.capacity_ml, public.product_variants.capacity_ml),
        last_sync_at = now(), last_sync_supplier_id = EXCLUDED.last_sync_supplier_id
      RETURNING id INTO v_vid;
    ELSE
      UPDATE public.product_variants SET
        attributes = COALESCE(attributes,'{}'::jsonb) || v_attrs,
        color_name=COALESCE(pv.color_name,color_name), color_code=COALESCE(pv.color_code,color_code),
        color_hex=COALESCE(pv.color_hex,color_hex), color_id=COALESCE(pv.color_id,color_id),
        stock_quantity = CASE WHEN is_active THEN COALESCE(pv.stock_quantity, stock_quantity) ELSE 0 END,
        size_code=COALESCE(pv.size_code,size_code),
        size_length_cm=COALESCE(pv.size_length_cm,size_length_cm),
        size_width_cm=COALESCE(pv.size_width_cm,size_width_cm),
        capacity_ml=COALESCE(pv.capacity_ml,capacity_ml),
        last_sync_at=now(), last_sync_supplier_id=p_supplier_id
      WHERE id=v_vid;
    END IF;

    -- FIX (chk_vss_cost_price_not_zero): só grava source de custo quando custo > 0.
    IF pv.cost_price IS NOT NULL AND pv.cost_price > 0 THEN
      INSERT INTO public.variant_supplier_sources (organization_id, variant_id, supplier_id, cost_price, supplier_sku, supplier_color_code, supplier_color_name, is_active, source, last_synced_at)
      VALUES (v_org, v_vid, p_supplier_id, pv.cost_price, pv.supplier_sku, pv.color_code, pv.color_name, true, 'silver', now())
      ON CONFLICT (variant_id, supplier_id) DO UPDATE SET
        cost_price          = EXCLUDED.cost_price,
        supplier_sku        = EXCLUDED.supplier_sku,
        supplier_color_code = EXCLUDED.supplier_color_code,
        supplier_color_name = EXCLUDED.supplier_color_name,
        is_active           = EXCLUDED.is_active,
        source              = EXCLUDED.source,
        last_synced_at      = EXCLUDED.last_synced_at;
    END IF;

    UPDATE public.produtos_padronizacao_variantes SET status='promoted', variant_id=v_vid, updated_at=now() WHERE id=pv.id;

    -- 3-fases: raw concluída ao chegar no Gold. FIX: limpa process_errors
    -- (promoção bem-sucedida supera erro anterior; respeita chk_spr_no_processed_with_errors).
    IF pv.raw_id IS NOT NULL THEN
      UPDATE public.supplier_products_raw
         SET status='processed', processed_at=now(), product_id=v_pid, variant_id=v_vid,
             process_errors=NULL
       WHERE id=pv.raw_id AND status <> 'processed';
    END IF;

    v_count := v_count + 1;
  END LOOP;
  RETURN jsonb_build_object('success',true,'product_id',v_pid,'variantes_promovidas',v_count);
END;
$function$;

DO $acl$
DECLARE v_dif text;
BEGIN
  SELECT 'dono/acl mudou' INTO v_dif
    FROM _pvp_acl_antes a, pg_proc p
   WHERE p.oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure
     AND (pg_get_userbyid(p.proowner) IS DISTINCT FROM a.dono OR p.proacl::text IS DISTINCT FROM a.acl);
  IF v_dif IS NOT NULL THEN RAISE EXCEPTION 'rollback 1.1: %', v_dif; END IF;
  IF md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) <> 'f00869f0b5dc1a265805483aa877101e' THEN
    RAISE EXCEPTION 'rollback 1.1: md5 depois do CREATE OR REPLACE não é o do corpo anterior (f00869f0b5dc1a265805483aa877101e)';
  END IF;
END
$acl$;
DROP TABLE pg_temp._pvp_acl_antes;

DO $dados$
DECLARE
  v_prev_src text := current_setting('app.write_source', true);
  v_prev_bulk text := current_setting('app.bulk_import_mode', true);
  v_n_upd int := 0; v_n_pv int := 0; v_n_sw int := 0;
BEGIN
  IF to_regclass('public._bkp_pvp_vss_20261213') IS NULL THEN
    RAISE NOTICE 'rollback 1.1: tabelas de backup não existem; só a função foi revertida';
    RETURN;
  END IF;
  PERFORM set_config('app.write_source', 'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  UPDATE public.variant_supplier_sources v
     SET cost_price = b.cost_price,
       supplier_thumbnail = b.supplier_thumbnail,
       supplier_images = b.supplier_images,
       supplier_videos = b.supplier_videos,
       sale_multiplier = b.sale_multiplier,
       cost_price_2 = b.cost_price_2,
       min_qty_1 = b.min_qty_1,
       min_qty_2 = b.min_qty_2,
       min_qty_3 = b.min_qty_3,
       min_qty_4 = b.min_qty_4,
       min_qty_5 = b.min_qty_5,
       next_quantity_1 = b.next_quantity_1,
       next_quantity_2 = b.next_quantity_2,
       next_quantity_3 = b.next_quantity_3,
       next_quantity_4 = b.next_quantity_4,
       next_quantity_5 = b.next_quantity_5,
       next_quantity_6 = b.next_quantity_6,
       next_date_1 = b.next_date_1,
       next_date_2 = b.next_date_2,
       next_date_3 = b.next_date_3,
       next_date_4 = b.next_date_4,
       next_date_5 = b.next_date_5,
       next_date_6 = b.next_date_6
    FROM public._bkp_pvp_vss_20261213 b
   WHERE b.id = v.id AND b.bkp_op = 'update'
     AND (v.cost_price IS DISTINCT FROM b.cost_price
        OR v.supplier_thumbnail IS DISTINCT FROM b.supplier_thumbnail
        OR v.supplier_images IS DISTINCT FROM b.supplier_images
        OR v.supplier_videos IS DISTINCT FROM b.supplier_videos
        OR v.sale_multiplier IS DISTINCT FROM b.sale_multiplier
        OR v.cost_price_2 IS DISTINCT FROM b.cost_price_2
        OR v.min_qty_1 IS DISTINCT FROM b.min_qty_1
        OR v.min_qty_2 IS DISTINCT FROM b.min_qty_2
        OR v.min_qty_3 IS DISTINCT FROM b.min_qty_3
        OR v.min_qty_4 IS DISTINCT FROM b.min_qty_4
        OR v.min_qty_5 IS DISTINCT FROM b.min_qty_5
        OR v.next_quantity_1 IS DISTINCT FROM b.next_quantity_1
        OR v.next_quantity_2 IS DISTINCT FROM b.next_quantity_2
        OR v.next_quantity_3 IS DISTINCT FROM b.next_quantity_3
        OR v.next_quantity_4 IS DISTINCT FROM b.next_quantity_4
        OR v.next_quantity_5 IS DISTINCT FROM b.next_quantity_5
        OR v.next_quantity_6 IS DISTINCT FROM b.next_quantity_6
        OR v.next_date_1 IS DISTINCT FROM b.next_date_1
        OR v.next_date_2 IS DISTINCT FROM b.next_date_2
        OR v.next_date_3 IS DISTINCT FROM b.next_date_3
        OR v.next_date_4 IS DISTINCT FROM b.next_date_4
        OR v.next_date_5 IS DISTINCT FROM b.next_date_5
        OR v.next_date_6 IS DISTINCT FROM b.next_date_6);
  GET DIAGNOSTICS v_n_upd = ROW_COUNT;

  -- price_updated_at: o gatilho trg_track_price_updated_vss o regrava (now()) quando cost_price_2 muda; 2º UPDATE, sem tocar nas colunas de preço, devolve o carimbo
  UPDATE public.variant_supplier_sources v
     SET price_updated_at = b.price_updated_at
    FROM public._bkp_pvp_vss_20261213 b
   WHERE b.id = v.id AND b.bkp_op = 'update' AND v.price_updated_at IS DISTINCT FROM b.price_updated_at;

  UPDATE public.product_variants pv
     SET next_quantity_1 = b.next_quantity_1,
       next_quantity_2 = b.next_quantity_2,
       next_quantity_3 = b.next_quantity_3,
       next_quantity_4 = b.next_quantity_4,
       next_quantity_5 = b.next_quantity_5,
       next_quantity_6 = b.next_quantity_6,
       next_date_1 = b.next_date_1,
       next_date_2 = b.next_date_2,
       next_date_3 = b.next_date_3,
       next_date_4 = b.next_date_4,
       next_date_5 = b.next_date_5,
       next_date_6 = b.next_date_6
    FROM public._bkp_pvp_pv_20261213 b
   WHERE b.id = pv.id
     AND (pv.next_quantity_1 IS DISTINCT FROM b.next_quantity_1
        OR pv.next_quantity_2 IS DISTINCT FROM b.next_quantity_2
        OR pv.next_quantity_3 IS DISTINCT FROM b.next_quantity_3
        OR pv.next_quantity_4 IS DISTINCT FROM b.next_quantity_4
        OR pv.next_quantity_5 IS DISTINCT FROM b.next_quantity_5
        OR pv.next_quantity_6 IS DISTINCT FROM b.next_quantity_6
        OR pv.next_date_1 IS DISTINCT FROM b.next_date_1
        OR pv.next_date_2 IS DISTINCT FROM b.next_date_2
        OR pv.next_date_3 IS DISTINCT FROM b.next_date_3
        OR pv.next_date_4 IS DISTINCT FROM b.next_date_4
        OR pv.next_date_5 IS DISTINCT FROM b.next_date_5
        OR pv.next_date_6 IS DISTINCT FROM b.next_date_6);
  GET DIAGNOSTICS v_n_pv = ROW_COUNT;

  UPDATE public.products p SET color_swatches = b.color_swatches FROM public._bkp_pvp_products_20261213 b WHERE b.id = p.id AND p.color_swatches IS DISTINCT FROM b.color_swatches;
  GET DIAGNOSTICS v_n_sw = ROW_COUNT;

  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);
  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);
  RAISE NOTICE 'rollback 1.1: vss_restauradas=%, product_variants_restauradas=%, swatches_restaurados=% (VSS criadas pelo backfill permanecem)', v_n_upd, v_n_pv, v_n_sw;
END
$dados$;
