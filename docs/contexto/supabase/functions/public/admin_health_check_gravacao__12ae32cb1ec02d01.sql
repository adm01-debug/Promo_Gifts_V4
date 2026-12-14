CREATE OR REPLACE FUNCTION public.admin_health_check_gravacao()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Guarda de papel na primeira instrução útil. service_role (rotinas internas) passa.
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Sem permissão: apenas administradores consultam a saúde da gravação'
      USING ERRCODE = '42501';
  END IF;

  RETURN public.fn_health_check_gravacao();
END;
$function$
