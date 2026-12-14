CREATE OR REPLACE FUNCTION public.charge_mockup_credits_for_job()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance   numeric(10,2);
  v_credit_id uuid;
  v_dia       numeric(10,2);
  v_mes       numeric(10,2);
  v_lim_dia   numeric(10,2);
  v_lim_mes   numeric(10,2);
BEGIN
  IF NEW.status = 'processing' AND (OLD.status IS NULL OR OLD.status != 'processing') THEN
    PERFORM public.fn_mockup_credits_ensure_account(NEW.user_id);

    SELECT id, balance, current_day_spent, current_month_spent, daily_limit, monthly_limit
      INTO v_credit_id, v_balance, v_dia, v_mes, v_lim_dia, v_lim_mes
    FROM public.mockup_credits
    WHERE user_id = NEW.user_id
    FOR UPDATE;

    IF v_credit_id IS NULL THEN
      RAISE EXCEPTION 'Conta de créditos não encontrada pro user %', NEW.user_id;
    END IF;

    IF v_balance < NEW.estimated_cost THEN
      RAISE EXCEPTION 'Saldo insuficiente: necessário R$ %, disponível R$ %',
        NEW.estimated_cost, v_balance;
    END IF;

    -- Limites de gasto (antes nao eram verificados em lugar nenhum).
    IF v_lim_dia IS NOT NULL AND v_lim_dia > 0
       AND COALESCE(v_dia, 0) + NEW.estimated_cost > v_lim_dia THEN
      RAISE EXCEPTION 'Limite diário de R$ % estourado: já gastou R$ % hoje e o job custa R$ %',
        v_lim_dia, COALESCE(v_dia, 0), NEW.estimated_cost;
    END IF;

    IF v_lim_mes IS NOT NULL AND v_lim_mes > 0
       AND COALESCE(v_mes, 0) + NEW.estimated_cost > v_lim_mes THEN
      RAISE EXCEPTION 'Limite mensal de R$ % estourado: já gastou R$ % no mês e o job custa R$ %',
        v_lim_mes, COALESCE(v_mes, 0), NEW.estimated_cost;
    END IF;

    UPDATE public.mockup_credits SET
      balance             = balance - NEW.estimated_cost,
      lifetime_spent      = lifetime_spent + NEW.estimated_cost,
      current_month_spent = current_month_spent + NEW.estimated_cost,
      current_day_spent   = current_day_spent + NEW.estimated_cost
    WHERE user_id = NEW.user_id;

    INSERT INTO public.mockup_credit_transactions (
      user_id, credit_account_id, type, amount, balance_before, balance_after, job_id, description
    ) VALUES (
      NEW.user_id, v_credit_id, 'charge', NEW.estimated_cost, v_balance,
      v_balance - NEW.estimated_cost, NEW.id,
      format('Geração de %s mockups - Job %s', NEW.total_mockups, NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$function$
