CREATE OR REPLACE FUNCTION public.fn_apply_kit_print_library(p_kit_component_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_areas integer := 0; r record;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Sem permissao para aplicar a biblioteca de pecas de kit' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.fn_kit_component_library_techniques(p_kit_component_id)) THEN
    RETURN 0;
  END IF;
  FOR r IN
    SELECT DISTINCT ON (a.location_code) a.location_code, a.location_name, a.location_order, a.max_width,
           a.max_height, a.shape, a.is_curved,
           CASE WHEN COALESCE(a.is_curved, false) THEN 'cilindrica' ELSE 'plana' END AS forma_area
      FROM public.kit_component_print_areas a
     WHERE a.kit_component_id = p_kit_component_id AND a.is_active
     ORDER BY a.location_code, a.technique_order NULLS LAST, a.created_at
  LOOP
    UPDATE public.kit_component_print_areas a
       SET is_active = false, updated_at = now()
     WHERE a.kit_component_id = p_kit_component_id AND a.location_code = r.location_code AND a.is_active
       AND a.tabela_preco_id NOT IN (SELECT b.tabela_preco_id FROM public.fn_kit_component_library_techniques(p_kit_component_id) b
                                      WHERE b.forma IN (r.forma_area, 'qualquer'));
    INSERT INTO public.kit_component_print_areas
      (kit_component_id, tabela_preco_id, location_code, location_name, location_order, max_width, max_height,
       shape, is_curved, technique_order, is_active)
    SELECT p_kit_component_id, b.tabela_preco_id, r.location_code, r.location_name, r.location_order, r.max_width,
           r.max_height, r.shape, r.is_curved, b.technique_order, true
      FROM public.fn_kit_component_library_techniques(p_kit_component_id) b
     WHERE b.forma IN (r.forma_area, 'qualquer')
    ON CONFLICT (kit_component_id, location_code, tabela_preco_id)
      DO UPDATE SET is_active = true, technique_order = EXCLUDED.technique_order, updated_at = now();
    v_areas := v_areas + 1;
  END LOOP;
  RETURN v_areas;
END $function$
