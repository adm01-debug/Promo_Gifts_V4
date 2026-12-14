CREATE OR REPLACE FUNCTION public.fn_expire_discount_approval_requests(p_pending_ttl interval DEFAULT '7 days'::interval, p_limite integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_approved int := 0;
  v_pending  int := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND session_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'fn_expire_discount_approval_requests: acesso negado' USING ERRCODE = '42501';
  END IF;
  IF p_pending_ttl IS NULL OR p_pending_ttl <= interval '0' THEN
    RAISE EXCEPTION 'fn_expire_discount_approval_requests: p_pending_ttl invalido (%)', p_pending_ttl
      USING ERRCODE = '22023';
  END IF;
  IF p_limite IS NULL OR p_limite <= 0 THEN
    RAISE EXCEPTION 'fn_expire_discount_approval_requests: p_limite invalido (%)', p_limite
      USING ERRCODE = '22023';
  END IF;

  -- Aprovacoes vencidas: valid_until e a validade do desconto concedido.
  WITH alvo AS (
    SELECT d.id
      FROM public.discount_approval_requests d
     WHERE d.status = 'approved'
       AND d.valid_until IS NOT NULL
       AND d.valid_until < now()
     ORDER BY d.valid_until
     LIMIT p_limite
     FOR UPDATE SKIP LOCKED
  )
  UPDATE public.discount_approval_requests d
     SET status = 'expired'
    FROM alvo
   WHERE d.id = alvo.id;
  GET DIAGNOSTICS v_approved = ROW_COUNT;

  -- Pedidos que ninguem respondeu e ficaram na fila para sempre.
  WITH alvo AS (
    SELECT d.id
      FROM public.discount_approval_requests d
     WHERE d.status = 'pending'
       AND d.created_at < now() - p_pending_ttl
     ORDER BY d.created_at
     LIMIT p_limite
     FOR UPDATE SKIP LOCKED
  )
  UPDATE public.discount_approval_requests d
     SET status = 'expired',
         admin_notes = COALESCE(d.admin_notes,
           'Expirado automaticamente: sem resposta do supervisor por ' || p_pending_ttl::text)
    FROM alvo
   WHERE d.id = alvo.id;
  GET DIAGNOSTICS v_pending = ROW_COUNT;

  RETURN jsonb_build_object(
    'approved_vencidas', v_approved,
    'pending_vencidas',  v_pending,
    'total',             v_approved + v_pending
  );
END
$function$
