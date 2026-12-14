CREATE OR REPLACE FUNCTION public.fn_system_health_overview()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_summary       jsonb;
  v_summary_error text;
  v_checks        json;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_summary := public.fn_system_health_summary();
  EXCEPTION WHEN OTHERS THEN
    v_summary       := NULL;
    v_summary_error := SQLSTATE || ': ' || SQLERRM;
  END;

  SELECT COALESCE(json_agg(json_build_object('nome', q.check_name, 'resultado', q.result)
                           ORDER BY q.check_name), '[]'::json)
    INTO v_checks
  FROM public.vw_system_health_quick q;

  RETURN json_build_object(
    'generated_at',  now(),
    'summary',       v_summary,
    'summary_error', v_summary_error,
    'checks',        v_checks
  );
END;
$function$
