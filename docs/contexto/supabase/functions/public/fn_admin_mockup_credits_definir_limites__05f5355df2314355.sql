CREATE OR REPLACE FUNCTION public.fn_admin_mockup_credits_definir_limites(p_user_id uuid, p_daily_limit numeric, p_monthly_limit numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(p_daily_limit, 0) < 0 OR COALESCE(p_monthly_limit, 0) < 0 THEN
    RAISE EXCEPTION 'Limite nao pode ser negativo.' USING ERRCODE = '22023';
  END IF;

  PERFORM public.fn_mockup_credits_ensure_account(p_user_id);

  UPDATE public.mockup_credits
  SET daily_limit   = p_daily_limit,
      monthly_limit = p_monthly_limit
  WHERE user_id = p_user_id;
END;
$function$
