-- Rollback: supabase/rollbacks/20261213130000_rollback.sql
-- Regra canônica de encaixe é a do Kit Builder (`src/lib/kit-builder/volume-calculator.ts`):
--   capacidade = volume interno da caixa * 0.75 (`KIT_FIT_PACKING_EFFICIENCY`) e o item
--   precisa caber nas dimensões internas em alguma orientação (dims ordenadas).
-- `fn_check_item_fits` comparava com o volume cheio e ignorava orientação, então o servidor
-- aceitava item que o editor já reprovava (ex.: 30x2x2 cm numa caixa 20x20x20: volume cabe,
-- dimensão não). Alinha os três consumidores — editor (`checkItemFits`), orçamento no front
-- (`useKitFitsValidation`) e orçamento no servidor (`create_kit_quote_transactional`):
--   - `fits`, `available_volume` e `percentage_used` passam a usar a capacidade útil;
--   - `packaging_volume` passa a devolver a capacidade útil, porque é exatamente esse campo
--     que os dois consumidores de orçamento usam como limite;
--   - caixa ou produto sem dimensões devolve `fits = NULL` (sem dados), nunca um bloqueio
--     inventado — mesma semântica de `confidence: 'unknown'` no TS.

CREATE OR REPLACE FUNCTION public.fn_check_item_fits(
  p_packaging_id uuid,
  p_product_id uuid,
  p_current_used_liters numeric DEFAULT 0
)
 RETURNS TABLE(
   fits boolean,
   packaging_volume numeric,
   product_volume numeric,
   used_volume numeric,
   available_volume numeric,
   percentage_used numeric
 )
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  c_packing_efficiency CONSTANT NUMERIC := 0.75;
  v_pkg NUMERIC;
  v_capacity NUMERIC;
  v_prod NUMERIC;
  v_avail NUMERIC;
  v_has_dims BOOLEAN;
  v_item_dims NUMERIC[];
  v_box_dims NUMERIC[];
  v_orientation_ok BOOLEAN;
BEGIN
  SELECT ((COALESCE(p.internal_length_cm,0)*COALESCE(p.internal_width_cm,0)*COALESCE(p.internal_height_cm,0))/1000)::NUMERIC,
         CASE WHEN p.internal_length_cm IS NOT NULL
               AND p.internal_width_cm IS NOT NULL
               AND p.internal_height_cm IS NOT NULL
              THEN ARRAY(SELECT x FROM unnest(ARRAY[p.internal_length_cm, p.internal_width_cm, p.internal_height_cm]) AS u(x) ORDER BY x)
              ELSE NULL END
  INTO v_pkg, v_box_dims
  FROM products p WHERE p.id = p_packaging_id AND p.product_type = 'packaging';

  SELECT (CASE
      WHEN p.length_cm IS NOT NULL AND p.width_cm IS NOT NULL AND p.height_cm IS NOT NULL THEN (p.length_cm*p.width_cm*p.height_cm)/1000
      WHEN p.diameter_cm IS NOT NULL AND p.height_cm IS NOT NULL THEN (PI()*POWER(p.diameter_cm/2,2)*p.height_cm)/1000
      WHEN p.is_kit THEN (SELECT SUM(COALESCE(pkc.quantity,1)*CASE
            WHEN pkc.shape_type='cylindrical' AND pkc.diameter_mm IS NOT NULL AND pkc.height_mm IS NOT NULL THEN PI()*POWER(pkc.diameter_mm/20.0,2)*(pkc.height_mm/10.0)
            WHEN pkc.length_mm IS NOT NULL AND pkc.width_mm IS NOT NULL AND pkc.height_mm IS NOT NULL THEN (pkc.length_mm/10.0)*(pkc.width_mm/10.0)*(pkc.height_mm/10.0)
            WHEN pkc.shape_type='flat' AND pkc.length_mm IS NOT NULL AND pkc.width_mm IS NOT NULL THEN (pkc.length_mm/10.0)*(pkc.width_mm/10.0)*0.8
            ELSE 0 END)/1000 FROM product_kit_components pkc WHERE pkc.kit_product_id=p.id AND pkc.is_packaging=FALSE)
      ELSE NULL END)::NUMERIC,
    (p.length_cm IS NOT NULL OR p.diameter_cm IS NOT NULL OR p.is_kit),
    CASE WHEN p.length_cm IS NOT NULL AND p.width_cm IS NOT NULL AND p.height_cm IS NOT NULL
         THEN ARRAY(SELECT x FROM unnest(ARRAY[p.length_cm, p.width_cm, p.height_cm]) AS u(x) ORDER BY x)
         ELSE NULL END
  INTO v_prod, v_has_dims, v_item_dims
  FROM products p WHERE p.id = p_product_id;

  v_capacity := ROUND(COALESCE(v_pkg,0) * c_packing_efficiency, 2);
  v_avail := v_capacity - p_current_used_liters;

  v_orientation_ok := CASE
    WHEN v_item_dims IS NULL OR v_box_dims IS NULL THEN NULL
    ELSE (v_item_dims[1] <= v_box_dims[1]
          AND v_item_dims[2] <= v_box_dims[2]
          AND v_item_dims[3] <= v_box_dims[3])
  END;

  RETURN QUERY SELECT
    CASE
      WHEN v_box_dims IS NULL THEN NULL
      WHEN v_prod IS NULL OR NOT COALESCE(v_has_dims,FALSE) THEN NULL
      WHEN v_orientation_ok = FALSE THEN FALSE
      ELSE (v_prod <= v_avail)
    END,
    v_capacity,
    ROUND(v_prod,4),
    p_current_used_liters,
    ROUND(v_avail,2),
    ROUND((p_current_used_liters/NULLIF(v_capacity,0))*100,1);
END;
$function$;
