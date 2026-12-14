CREATE OR REPLACE FUNCTION public.fn_backfill_product_attributes_safe(p_batch_size integer DEFAULT 100, p_dry_run boolean DEFAULT true, p_after_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product RECORD;
  v_colors TEXT[];
  v_capacity INTEGER;
  v_dimensions JSONB;
  v_weight INTEGER;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_batch_size, 100), 1), 500);
  v_fill_colors BOOLEAN;
  v_fill_capacity BOOLEAN;
  v_fill_dims BOOLEAN;
  v_fill_weight BOOLEAN;
  v_rows INTEGER;
  v_processed INTEGER := 0;
  v_updated INTEGER := 0;
  v_last_id UUID;
  v_sample JSONB[] := '{}';
BEGIN
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden: requires admin role' USING ERRCODE = '42501';
  END IF;

  FOR v_product IN (
    SELECT id, name, colors, capacity_ml, length_cm, width_cm, height_cm, weight_g
    FROM products
    WHERE name IS NOT NULL
      AND (p_after_id IS NULL OR id > p_after_id)
      AND (
        (colors IS NULL OR jsonb_array_length(colors) = 0)
        OR capacity_ml IS NULL
      )
    ORDER BY id
    LIMIT v_limit
  ) LOOP
    v_processed := v_processed + 1;
    v_last_id := v_product.id;

    v_colors := fn_extract_color_from_name(v_product.name);
    v_capacity := fn_extract_capacity_from_name(v_product.name);
    v_dimensions := fn_extract_dimensions_from_name(v_product.name);
    v_weight := fn_extract_weight_from_name(v_product.name);

    -- Só preenche o que está vazio: nada cadastrado é sobrescrito.
    v_fill_colors := COALESCE(array_length(v_colors, 1), 0) > 0
      AND (v_product.colors IS NULL OR jsonb_array_length(v_product.colors) = 0);
    v_fill_capacity := v_capacity IS NOT NULL AND v_product.capacity_ml IS NULL;
    v_fill_dims := v_dimensions IS NOT NULL AND (
      (v_product.length_cm IS NULL AND (v_dimensions->>'length_cm') IS NOT NULL)
      OR (v_product.width_cm IS NULL AND (v_dimensions->>'width_cm') IS NOT NULL)
      OR (v_product.height_cm IS NULL AND (v_dimensions->>'height_cm') IS NOT NULL)
    );
    v_fill_weight := v_weight IS NOT NULL AND v_product.weight_g IS NULL;

    IF v_fill_colors OR v_fill_capacity OR v_fill_dims OR v_fill_weight THEN
      IF NOT p_dry_run THEN
        -- NÃO atualiza materials (evita erro de trigger).
        UPDATE products SET
          colors = CASE WHEN v_fill_colors THEN to_jsonb(v_colors) ELSE colors END,
          has_colors = CASE WHEN v_fill_colors THEN true ELSE has_colors END,
          capacity_ml = COALESCE(capacity_ml, v_capacity),
          has_capacity = CASE WHEN v_fill_capacity THEN true ELSE has_capacity END,
          length_cm = COALESCE(length_cm, (v_dimensions->>'length_cm')::NUMERIC),
          width_cm = COALESCE(width_cm, (v_dimensions->>'width_cm')::NUMERIC),
          height_cm = COALESCE(height_cm, (v_dimensions->>'height_cm')::NUMERIC),
          weight_g = COALESCE(weight_g, v_weight)
        WHERE id = v_product.id;
        GET DIAGNOSTICS v_rows = ROW_COUNT;
      ELSE
        v_rows := 1;
      END IF;

      IF v_rows > 0 THEN
        v_updated := v_updated + 1;
        IF v_updated <= 5 THEN
          v_sample := array_append(v_sample, jsonb_build_object(
            'name', LEFT(v_product.name, 50),
            'colors', CASE WHEN v_fill_colors THEN to_jsonb(v_colors) ELSE '[]'::jsonb END,
            'capacity_ml', CASE WHEN v_fill_capacity THEN to_jsonb(v_capacity) ELSE 'null'::jsonb END,
            'weight_g', CASE WHEN v_fill_weight THEN to_jsonb(v_weight) ELSE 'null'::jsonb END
          ));
        END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'processed', v_processed,
    'updated', v_updated,
    'dry_run', p_dry_run,
    'sample', to_jsonb(v_sample),
    -- NULL quando o lote veio incompleto: acabou a fila.
    'next_cursor', CASE WHEN v_processed >= v_limit THEN to_jsonb(v_last_id) ELSE 'null'::jsonb END
  );
END;
$function$
