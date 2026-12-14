CREATE OR REPLACE FUNCTION public.fn_admin_mockup_credits_painel(_limit integer DEFAULT 100)
 RETURNS TABLE(user_id uuid, email text, balance numeric, daily_limit numeric, monthly_limit numeric, current_day_spent numeric, current_month_spent numeric, last_reset_day date, last_reset_month date, lifetime_earned numeric, lifetime_spent numeric, jobs_total bigint, jobs_custo_estimado numeric, ultimo_job timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(_limit, 100), 1), 500);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    mc.user_id,
    u.email::text,
    mc.balance,
    mc.daily_limit,
    mc.monthly_limit,
    mc.current_day_spent,
    mc.current_month_spent,
    mc.last_reset_day,
    mc.last_reset_month,
    mc.lifetime_earned,
    mc.lifetime_spent,
    COALESCE(j.total, 0)::bigint,
    COALESCE(j.custo, 0)::numeric,
    j.ultimo
  FROM public.mockup_credits mc
  LEFT JOIN auth.users u ON u.id = mc.user_id
  LEFT JOIN (
    SELECT user_id, count(*) AS total, sum(COALESCE(estimated_cost, 0)) AS custo, max(created_at) AS ultimo
    FROM public.mockup_generation_jobs
    GROUP BY user_id
  ) j ON j.user_id = mc.user_id
  ORDER BY mc.current_month_spent DESC NULLS LAST, u.email
  LIMIT v_limit;
END;
$function$
