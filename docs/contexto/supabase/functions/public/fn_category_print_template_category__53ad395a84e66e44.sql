CREATE OR REPLACE FUNCTION public.fn_category_print_template_category(p_category_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH RECURSIVE sobe AS (
    SELECT c.id, c.parent_id, 0 AS nivel FROM public.categories c WHERE c.id = p_category_id
    UNION ALL
    SELECT c.id, c.parent_id, s.nivel + 1
    FROM public.categories c JOIN sobe s ON c.id = s.parent_id
    WHERE s.nivel < 10
  )
  SELECT s.id FROM sobe s
  WHERE EXISTS (
    SELECT 1 FROM public.category_print_areas cpa
    JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
    WHERE cpa.category_id = s.id AND cpa.ativo AND cpa.deleted_at IS NULL
      AND cat.ativo AND cat.deleted_at IS NULL)
  ORDER BY s.nivel
  LIMIT 1;
$function$
