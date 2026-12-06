CREATE OR REPLACE FUNCTION public.fn_kit_material_resolve(p_text text, p_supplier_id uuid)
 RETURNS TABLE(material_type_id uuid, secondary_material_type_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH partes AS (
    SELECT sp.sort_order,
           COALESCE(
             (SELECT e.promo_type_id
                FROM supplier_materials sm
                JOIN material_equivalences e ON e.supplier_material_id = sm.id
               WHERE lower(trim(sm.api_material_name)) = lower(trim(sp.material_part))
                 AND e.promo_type_id IS NOT NULL
               ORDER BY (sm.supplier_id = p_supplier_id) DESC NULLS LAST, e.confidence_score DESC NULLS LAST
               LIMIT 1),
             fn_find_material_type_id(sp.material_part)) AS tipo
      FROM fn_split_materials(p_text) sp
  ), uteis AS (
    SELECT tipo, row_number() OVER (ORDER BY min(sort_order)) AS n
      FROM partes WHERE tipo IS NOT NULL GROUP BY tipo
  )
  SELECT (SELECT tipo FROM uteis WHERE n = 1), (SELECT tipo FROM uteis WHERE n = 2)
   WHERE EXISTS (SELECT 1 FROM uteis);
$function$
