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
  v_amostra         jsonb := '[]'::jsonb;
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
                AND v_sku = (raw_data->>'referencia') || 'P')
            OR supplier_sku || 'P' = v_sku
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
                AND v_sku = (raw_data->>'referencia') || 'P')
            OR supplier_sku || 'P' = v_sku
          )
      ) THEN
        v_nao_encontrados := v_nao_encontrados + 1;
      END IF;

    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_amostra) < 5 THEN
        v_amostra := v_amostra || jsonb_build_object('sku', v_sku, 'erro', left(SQLERRM, 200));
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'atualizados',     v_atualizados,
    'nao_encontrados', v_nao_encontrados,
    'erros',           v_erros,
    'amostra_erros',   v_amostra,
    'total_input',     jsonb_array_length(p_produtos)
  );
END;
$function$
