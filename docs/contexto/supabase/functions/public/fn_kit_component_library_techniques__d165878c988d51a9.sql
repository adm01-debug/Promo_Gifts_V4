CREATE OR REPLACE FUNCTION public.fn_kit_component_library_techniques(p_kit_component_id uuid)
 RETURNS TABLE(forma text, tabela_preco_id uuid, technique_order integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT l.forma, l.tabela_preco_id, l.technique_order
    FROM public.product_kit_components c
    JOIN public.material_types mt ON mt.id = c.material_type_id
    LEFT JOIN public.material_groups mg ON mg.id = mt.group_id
    JOIN public.kit_component_print_library l
      ON l.is_active AND l.component_type_code = c.component_type_code
     AND (mt.slug = ANY (l.materiais) OR mg.slug = ANY (l.materiais))
   WHERE c.id = p_kit_component_id AND NOT COALESCE(c.is_packaging, false);
$function$
