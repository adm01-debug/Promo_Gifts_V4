CREATE OR REPLACE FUNCTION public.fn_admin_mockup_credits_resetar()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_afetados integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::integer INTO v_afetados
  FROM public.mockup_credits
  WHERE last_reset_day IS NULL OR last_reset_day < CURRENT_DATE
     OR last_reset_month IS NULL OR last_reset_month < date_trunc('month', CURRENT_DATE)::date;

  PERFORM public.reset_mockup_credit_limits();

  RETURN v_afetados;
END;
$function$
