CREATE OR REPLACE FUNCTION public.fn_product_body_material(p_product_id uuid)
 RETURNS TABLE(type_slug text, group_slug text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT mt.slug::text, mg.slug::text
    FROM public.product_materials pm
    JOIN public.material_types mt ON mt.id = pm.material_id
    LEFT JOIN public.material_groups mg ON mg.id = mt.group_id
   WHERE pm.product_id = p_product_id AND COALESCE(pm.is_active, true)
   ORDER BY (pm.part = 'corpo') DESC NULLS LAST, pm.sort_order NULLS LAST, pm.created_at
   LIMIT 1;
$function$
