CREATE OR REPLACE FUNCTION public.fn_f3c_avaliar_travas(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(product_id uuid, campo text, resultado text)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_campo text;
  v_expr  text;
  v_tipo  text;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'fn_f3c_avaliar_travas: sem permissão (%).', current_user USING ERRCODE = '42501';
  END IF;

  FOR v_campo IN
    SELECT DISTINCT u.f FROM public.products p, LATERAL unnest(p.locked_fields) AS u(f)
     WHERE p_ids IS NULL OR p.id = ANY (p_ids)
     ORDER BY 1
  LOOP
    -- Valor que a Prata entregaria ao Ouro na promoção (espelha fn_promote_padronizacao). NULL = sem coluna equivalente.
    v_expr := CASE v_campo
      WHEN 'name'               THEN 'public.fn_display_product_name(s.name)'
      WHEN 'engraving_type'     THEN 'COALESCE((SELECT t.codigo FROM public.supplier_value_mappings m JOIN public.tecnicas_gravacao t ON t.codigo = m.target_value WHERE m.supplier_id = s.supplier_id AND m.field_type = ''technique'' AND m.is_active AND lower(btrim(m.source_value)) = lower(btrim(s.engraving_type)) ORDER BY m.sort_order NULLS LAST, m.id LIMIT 1), (SELECT t2.codigo FROM public.tecnicas_gravacao t2 WHERE t2.codigo = s.engraving_type), s.engraving_type)'
      WHEN 'category_id'        THEN 'public.fn_f3c_depara_categoria_segura(s)'
      WHEN 'main_category_id'   THEN 'public.fn_f3c_depara_categoria_segura(s)'
      WHEN 'cost_price'         THEN 'NULLIF(s.cost_price, 0)'
      WHEN 'suggested_price'    THEN 'NULLIF(s.suggested_price, 0)'
      WHEN 'ncm_code'           THEN 'NULLIF(s.ncm_code, ''00000000'')'
      WHEN 'weight_g'           THEN 'NULLIF(s.weight_g, 0)'
      WHEN 'height_cm'          THEN 'NULLIF(s.height_cm, 0)'
      WHEN 'width_cm'           THEN 'NULLIF(s.width_cm, 0)'
      WHEN 'length_cm'          THEN 'NULLIF(s.length_cm, 0)'
      WHEN 'circumference_cm'   THEN 'NULLIF(s.circumference_cm, 0)'
      WHEN 'diameter_cm'        THEN 'NULLIF(s.diameter_cm, 0)'
      WHEN 'capacity_ml'        THEN 'NULLIF(s.capacity_ml, 0)'
      WHEN 'description'        THEN 's.description'
      WHEN 'short_description'  THEN 's.short_description'
      WHEN 'primary_image_url'  THEN 's.primary_image_url'
      WHEN 'images'             THEN 's.images'
      WHEN 'dimensions_display' THEN 's.dimensions_display'
      WHEN 'box_length_cm'      THEN 's.box_length_cm'
      WHEN 'box_width_cm'       THEN 's.box_width_cm'
      WHEN 'box_height_cm'      THEN 's.box_height_cm'
      WHEN 'box_weight_kg'      THEN 's.box_weight_kg'
      WHEN 'box_volume_cm3'     THEN 's.box_volume_cm3'
      WHEN 'box_quantity'       THEN 's.box_quantity'
      WHEN 'box_inner_quantity' THEN 's.box_inner_quantity'
      WHEN 'brand'              THEN 's.brand'
      WHEN 'packing_type'       THEN 's.packing_type'
      WHEN 'repacking_type'     THEN 's.repacking_type'
      WHEN 'capacities'         THEN 's.capacities'
      WHEN 'ipi_rate'           THEN 's.ipi_rate'
      WHEN 'colors'             THEN 's.colors'
      WHEN 'combined_sizes'     THEN 's.combined_sizes'
      WHEN 'box_image'          THEN 's.box_image'
      WHEN 'is_textil'          THEN 's.is_textil'
      ELSE NULL
    END;
    SELECT format_type(a.atttypid, a.atttypmod) INTO v_tipo
      FROM pg_attribute a
     WHERE a.attrelid = 'public.products'::regclass AND a.attname = v_campo AND a.attnum > 0 AND NOT a.attisdropped;

    IF v_expr IS NULL OR v_tipo IS NULL THEN
      -- sem par na Prata (sale_price, is_active, stock_quantity, min_quantity, 'active'...): a trava fica
      RETURN QUERY
        SELECT p.id, v_campo, 'sem_par'::text
          FROM public.products p
         WHERE v_campo = ANY (p.locked_fields)
           AND (p_ids IS NULL OR p.id = ANY (p_ids))
           AND EXISTS (SELECT 1 FROM public.product_edit_audit b WHERE b.product_id = p.id AND b.campo = v_campo AND b.classe = 'baseline')
           AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit h WHERE h.product_id = p.id AND h.campo = v_campo AND h.classe = 'humana');
    ELSE
      RETURN QUERY EXECUTE format($q$
        SELECT p.id, %1$L::text,
               CASE WHEN s.id IS NULL THEN 'sem_par'
                    WHEN pv.val IS NULL AND p.%2$I IS NULL THEN 'candidato'
                    WHEN pv.val IS NULL THEN 'sem_valor_prata'
                    WHEN to_jsonb(p.%2$I) IS NOT DISTINCT FROM to_jsonb(pv.val) THEN 'candidato'
                    ELSE 'divergente' END
          FROM public.products p
          LEFT JOIN public.produtos_padronizacao s ON s.id = p.padronizacao_id
          CROSS JOIN LATERAL (SELECT (%3$s)::%4$s AS val) pv
         WHERE %1$L = ANY (p.locked_fields)
           AND ($1 IS NULL OR p.id = ANY ($1))
           AND EXISTS (SELECT 1 FROM public.product_edit_audit b WHERE b.product_id = p.id AND b.campo = %1$L AND b.classe = 'baseline')
           AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit h WHERE h.product_id = p.id AND h.campo = %1$L AND h.classe = 'humana')
      $q$, v_campo, v_campo, v_expr, v_tipo) USING p_ids;
    END IF;
  END LOOP;
END;
$function$
