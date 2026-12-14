CREATE OR REPLACE FUNCTION public.fn_admin_mockup_credits_ajustar(p_user_id uuid, p_delta numeric, p_motivo text DEFAULT NULL::text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_credit_id uuid;
  v_antes     numeric(10,2);
  v_depois    numeric(10,2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL OR COALESCE(p_delta, 0) = 0 THEN
    RAISE EXCEPTION 'Informe o usuario e um valor diferente de zero.' USING ERRCODE = '22023';
  END IF;

  v_credit_id := public.fn_mockup_credits_ensure_account(p_user_id);

  SELECT balance INTO v_antes FROM public.mockup_credits WHERE id = v_credit_id FOR UPDATE;

  IF v_antes + p_delta < 0 THEN
    RAISE EXCEPTION 'Ajuste deixaria o saldo negativo: saldo R$ %, ajuste R$ %.', v_antes, p_delta
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.mockup_credits
  SET balance        = balance + p_delta,
      lifetime_earned = lifetime_earned + GREATEST(p_delta, 0)
  WHERE id = v_credit_id
  RETURNING balance INTO v_depois;

  INSERT INTO public.mockup_credit_transactions (
    user_id, credit_account_id, type, amount, balance_before, balance_after, description
  ) VALUES (
    p_user_id, v_credit_id,
    CASE WHEN p_delta > 0 THEN 'grant' ELSE 'charge' END,
    abs(p_delta), v_antes, v_depois,
    COALESCE(NULLIF(btrim(p_motivo), ''), 'Ajuste manual pelo painel de creditos de mockup')
  );

  RETURN v_depois;
END;
$function$
