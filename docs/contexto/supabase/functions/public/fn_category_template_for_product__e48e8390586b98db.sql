CREATE OR REPLACE FUNCTION public.fn_category_template_for_product(p_product_id uuid, p_model_category uuid)
 RETURNS TABLE(tabela_preco_id uuid, location_code text, location_name text, location_order integer, max_width numeric, max_height numeric, is_curved boolean, shape text, technique_order integer, min_quantidade integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH mat AS (SELECT * FROM public.fn_product_body_material(p_product_id)),
       attr AS (SELECT a.* FROM public.product_print_attributes a WHERE a.product_id = p_product_id)
  SELECT cat.tabela_preco_id, cpa.location_code, cpa.location_name, cpa.location_order,
         COALESCE(cat.max_width, cpa.max_width), COALESCE(cat.max_height, cpa.max_height),
         cpa.is_curved, cpa.shape, cat.technique_order, cat.min_quantidade
    FROM public.category_print_areas cpa
    JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
   WHERE cpa.category_id = p_model_category
     AND cpa.ativo AND cpa.deleted_at IS NULL AND cat.ativo AND cat.deleted_at IS NULL
     AND (cat.materiais IS NULL
          OR EXISTS (SELECT 1 FROM mat WHERE mat.type_slug = ANY (cat.materiais) OR mat.group_slug = ANY (cat.materiais)))
     AND (cat.requisito IS NULL
          OR (cat.requisito = 'corpo_cilindrico' AND EXISTS (SELECT 1 FROM attr WHERE attr.corpo_cilindrico))
          OR (cat.requisito = 'preparado_sublimacao' AND EXISTS (SELECT 1 FROM attr WHERE attr.preparado_sublimacao))
          OR (cat.requisito = 'parede_simples' AND EXISTS (SELECT 1 FROM attr WHERE attr.parede = 'simples')));
$function$
