CREATE OR REPLACE FUNCTION public.fn_spot_stock_collect_dispatch()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'net', 'vault', 'pg_temp'
AS $function$
DECLARE
  v_key        text;
  v_req        bigint;
  v_log_id     bigint;
  v_last_ok    timestamptz;
  v_pending    boolean;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_collect_dispatch')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  -- Nao empilha coleta: se qualquer fase anterior ainda espera resposta do
  -- pg_net, nao dispara outra. O harvest (:25) processa a anterior antes.
  SELECT EXISTS (
    SELECT 1 FROM public.spot_stock_collect_log
    WHERE phase IN ('auth', 'stocks') AND status = 'pending'
      AND started_at > now() - interval '30 minutes'
  ) INTO v_pending;

  IF v_pending THEN
    RETURN jsonb_build_object('skipped', 'coleta_anterior_pendente', 'at', now());
  END IF;

  v_key := public.fn_get_spot_access_key();

  IF v_key IS NULL OR length(v_key) = 0 THEN
    INSERT INTO public.spot_stock_collect_log (phase, status, error_message)
    VALUES ('auth', 'error', 'SPOT_ACCESS_KEY ausente no Vault')
    RETURNING id INTO v_log_id;
    RAISE EXCEPTION 'fn_spot_stock_collect_dispatch: SPOT_ACCESS_KEY ausente no Vault';
  END IF;

  -- A API responde o token de sessao no corpo: {"Token":"<32 hex>"}.
  -- O pg_net entrega a resposta de forma assincrona; o token e lido no harvest.
  SELECT net.http_get(
    url                  := 'https://ws.spotgifts.com.br/api/v1SSL/AuthenticateClient?accessKey=' || v_key,
    timeout_milliseconds := 15000
  ) INTO v_req;

  INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
  VALUES ('auth', 'pending', v_req)
  RETURNING id INTO v_log_id;

  RETURN jsonb_build_object(
    'dispatched', 'auth',
    'request_id', v_req,
    'log_id', v_log_id,
    'at', now()
  );
END;
$function$
