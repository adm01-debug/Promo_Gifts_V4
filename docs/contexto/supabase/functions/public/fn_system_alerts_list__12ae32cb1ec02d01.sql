CREATE OR REPLACE FUNCTION public.fn_system_alerts_list()
 RETURNS TABLE(codigo text, severidade text, mensagem text, detalhe text, apurado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT a.codigo, a.severidade, a.mensagem, a.detalhe, a.detected_at
  FROM public.v_system_alerts a;
END;
$function$
