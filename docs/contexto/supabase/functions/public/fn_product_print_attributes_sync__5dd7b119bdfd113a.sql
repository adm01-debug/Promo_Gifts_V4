CREATE OR REPLACE FUNCTION public.fn_product_print_attributes_sync(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_cat uuid; v_model uuid; v_lig integer := 0; v_desl integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Sem permissao para mudar as marcas de gravacao' USING ERRCODE = '42501';
  END IF;

  SELECT p.category_id INTO v_cat FROM public.products p WHERE p.id = p_product_id;
  IF v_cat IS NULL THEN
    RETURN jsonb_build_object('modelo', false);
  END IF;
  v_model := public.fn_category_print_template_category(v_cat);
  IF v_model IS NULL THEN
    RETURN jsonb_build_object('modelo', false);
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS _ppa_req (tabela_preco_id uuid, location_code text, location_name text,
    location_order integer, max_width numeric, max_height numeric, is_curved boolean, shape text,
    technique_order integer, min_quantidade integer, cumpre boolean) ON COMMIT DROP;
  TRUNCATE _ppa_req;

  -- técnicas do modelo que dependem de marca e servem ao material do corpo
  INSERT INTO _ppa_req
  SELECT cat.tabela_preco_id, cpa.location_code, cpa.location_name, cpa.location_order,
         COALESCE(cat.max_width, cpa.max_width), COALESCE(cat.max_height, cpa.max_height),
         cpa.is_curved, cpa.shape, cat.technique_order, cat.min_quantidade,
         EXISTS (SELECT 1 FROM public.fn_category_template_for_product(p_product_id, v_model) t
                  WHERE t.tabela_preco_id = cat.tabela_preco_id AND t.location_code = cpa.location_code)
    FROM public.category_print_areas cpa
    JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
   WHERE cpa.category_id = v_model
     AND cpa.ativo AND cpa.deleted_at IS NULL AND cat.ativo AND cat.deleted_at IS NULL
     AND cat.requisito IS NOT NULL
     AND (cat.materiais IS NULL
          OR EXISTS (SELECT 1 FROM public.fn_product_body_material(p_product_id) m
                      WHERE m.type_slug = ANY (cat.materiais) OR m.group_slug = ANY (cat.materiais)));

  UPDATE public.print_area_techniques pat
     SET is_active = false, updated_at = now()
    FROM _ppa_req r
   WHERE pat.product_id = p_product_id AND NOT r.cumpre AND pat.is_active
     AND pat.location_code = r.location_code AND pat.tabela_preco_id = r.tabela_preco_id;
  GET DIAGNOSTICS v_desl = ROW_COUNT;

  INSERT INTO public.print_area_techniques
    (product_id, tabela_preco_id, location_code, location_name, location_order,
     max_width, max_height, is_curved, shape, technique_order, is_active, notes)
  SELECT p_product_id, r.tabela_preco_id, r.location_code, r.location_name, r.location_order,
         r.max_width, r.max_height, r.is_curved, r.shape, r.technique_order, true,
         'modelo_categoria v2 (cat='||v_model||') · marca de gravacao'
         || CASE WHEN r.min_quantidade IS NOT NULL THEN ' · mín. '||r.min_quantidade||' un.' ELSE '' END
    FROM _ppa_req r
   WHERE r.cumpre
     AND NOT EXISTS (SELECT 1 FROM public.print_area_techniques x
                      WHERE x.product_id = p_product_id AND x.location_code = r.location_code
                        AND x.tabela_preco_id = r.tabela_preco_id AND x.is_active)
  ON CONFLICT (product_id, location_code, tabela_preco_id)
    DO UPDATE SET is_active = true, updated_at = now();
  GET DIAGNOSTICS v_lig = ROW_COUNT;

  RETURN jsonb_build_object('modelo', true, 'ligadas', v_lig, 'desligadas', v_desl);
END $function$
