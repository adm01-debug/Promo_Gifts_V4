CREATE OR REPLACE FUNCTION public.fn_mockup_credits_ensure_account(p_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_id FROM public.mockup_credits WHERE user_id = p_user_id;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  INSERT INTO public.mockup_credits (
    user_id, balance, daily_limit, monthly_limit,
    current_day_spent, current_month_spent,
    lifetime_earned, lifetime_spent,
    last_reset_day, last_reset_month
  ) VALUES (
    p_user_id, 0.00, 25.00, 300.00,
    0.00, 0.00,
    0.00, 0.00,
    CURRENT_DATE, date_trunc('month', CURRENT_DATE)::date
  )
  ON CONFLICT (user_id) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM public.mockup_credits WHERE user_id = p_user_id;
  END IF;

  RETURN v_id;
END;
$function$
