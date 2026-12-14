CREATE OR REPLACE FUNCTION public.fn_dev_pipeline_known_issues(p_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
               jsonb_build_object(
                 'id', k.id,
                 'bug_id', k.bug_id,
                 'severity', k.severity,
                 'status', k.status,
                 'layer', k.layer,
                 'table_affected', k.table_affected,
                 'column_affected', k.column_affected,
                 'title', k.title,
                 'description', k.description,
                 'root_cause', k.root_cause,
                 'fix_instructions', k.fix_instructions,
                 'detected_at', k.detected_at,
                 'fixed_at', k.fixed_at,
                 'supplier_name', s.name
               )
               ORDER BY (k.status = 'open') DESC,
                        CASE k.severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
                        k.detected_at DESC
             )
        FROM public.pipeline_known_issues k
        LEFT JOIN public.suppliers s ON s.id = k.supplier_id
       WHERE p_status IS NULL OR k.status = p_status
    ),
    '[]'::jsonb
  );
END;
$function$
