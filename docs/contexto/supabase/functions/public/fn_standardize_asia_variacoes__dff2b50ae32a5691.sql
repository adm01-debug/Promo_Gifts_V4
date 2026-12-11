CREATE OR REPLACE FUNCTION public.fn_standardize_asia_variacoes(p_raw_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r          public.supplier_products_raw%ROWTYPE;
  v_asia     constant uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_parent   text;
  it         jsonb;
  v_ref      text; v_cname text; v_chex text; v_stock int; v_cost numeric; v_nd1 date; v_nq1 int;
  v_col      RECORD; v_fname text; v_fcode text; v_fhex text; v_canonical_id uuid;
  v_n        int := 0;
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'raw_nao_encontrado'); END IF;
  IF r.supplier_id <> v_asia OR jsonb_typeof(r.raw_data -> 'variacoes') <> 'array' THEN
    RETURN jsonb_build_object('success', true, 'handled', false);
  END IF;
  v_parent := public.fn_derive_parent_ref(r.supplier_id, r.supplier_reference, r.raw_data);

  FOR it IN SELECT e FROM jsonb_array_elements(r.raw_data -> 'variacoes') AS t(e) LOOP
    v_ref := NULLIF(TRIM(it ->> 'referencia'), '');
    CONTINUE WHEN v_ref IS NULL;
    v_cname := COALESCE(NULLIF(TRIM(it #>> '{atributos,cor,value}'), ''), NULLIF(TRIM(it #>> '{atributos,cor,name}'), ''));
    v_chex  := NULLIF(TRIM(it #>> '{atributos,cor,hexadecimal}'), '');
    v_stock := GREATEST(0, public.fn_safe_int(it ->> 'qtd_estoque'));
    v_cost  := public.fn_safe_num(COALESCE(NULLIF(TRIM(it ->> 'preco'), ''), r.raw_data ->> 'preco'));
    IF v_cost IS NOT NULL AND (v_cost < 0 OR v_cost > 999999.9999) THEN v_cost := NULL; END IF;
    v_nd1 := CASE WHEN (it -> 'previsao_entrega' -> 0 ->> 'data') ~ '^\d{4}-\d{2}-\d{2}'
                  THEN LEFT(it -> 'previsao_entrega' -> 0 ->> 'data', 10)::date END;
    v_nq1 := public.fn_safe_int(it -> 'previsao_entrega' -> 0 ->> 'quantidade');

    SELECT * INTO v_col FROM public.fn_match_supplier_color(r.supplier_id, NULL, NULL, v_cname, v_chex);
    v_fname := public.fn_normalize_product_name(COALESCE(v_col.color_name, v_cname));
    v_fcode := v_col.color_code;
    v_fhex  := COALESCE(v_col.color_hex, v_chex);
    v_canonical_id := public.fn_match_canonical_color(v_fname, v_fhex);

    INSERT INTO public.produtos_padronizacao_variantes AS pv (
      raw_id, supplier_id, parent_reference, variant_reference, sku, supplier_sku,
      color_name, color_code, color_hex, color_id,
      stock_quantity, cost_price, is_active, status, next_quantity_1, next_date_1
    ) VALUES (
      r.id, r.supplier_id, v_parent, v_ref, 'ASIA-' || v_ref, v_ref,
      v_fname, v_fcode, v_fhex, v_canonical_id,
      v_stock, v_cost, true, 'standardized'::public.produtos_padronizacao_status, v_nq1, v_nd1
    )
    ON CONFLICT (supplier_id, variant_reference) DO UPDATE SET
      raw_id = EXCLUDED.raw_id, parent_reference = EXCLUDED.parent_reference, sku = EXCLUDED.sku,
      supplier_sku = EXCLUDED.supplier_sku, color_name = EXCLUDED.color_name, color_code = EXCLUDED.color_code,
      color_hex = EXCLUDED.color_hex, color_id = COALESCE(EXCLUDED.color_id, pv.color_id),
      stock_quantity = EXCLUDED.stock_quantity, cost_price = EXCLUDED.cost_price,
      is_active = EXCLUDED.is_active, status = EXCLUDED.status,
      next_quantity_1 = EXCLUDED.next_quantity_1, next_date_1 = EXCLUDED.next_date_1,
      updated_at = now();
    v_n := v_n + 1;
  END LOOP;

  IF v_n = 0 THEN RETURN jsonb_build_object('success', true, 'handled', false); END IF;
  RETURN jsonb_build_object('success', true, 'handled', true, 'parent', v_parent, 'variantes', v_n);
END;
$function$
