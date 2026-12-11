CREATE OR REPLACE FUNCTION public.fn_depara_categoria(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT scm.category_id
    FROM public.fn_depara_codigos(p_supplier_id, p_raw, p_pad) e
    JOIN public.supplier_categories sc
      ON sc.supplier_id = p_supplier_id AND TRIM(sc.supplier_code) = TRIM(e.codigo)
     AND NOT sc.ignorar_na_categorizacao
    JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
    JOIN public.categories c ON c.id = scm.category_id AND c.is_active
   WHERE TRIM(COALESCE(e.codigo, '')) <> ''
   ORDER BY c.level DESC NULLS LAST, e.prioridade, e.ordem
   LIMIT 1;
$function$
