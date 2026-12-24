-- Resgatado de volume Docker orfao (esquema 1fb41f3a6611); NAO e migration.
-- Itens: FUNCTION:_dbg2
-- Bancos de origem (exemplos): 171c3948aa61/dbg (+0)

CREATE FUNCTION public._dbg2(pid uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE v_uid uuid := auth.uid(); v_quote public.quotes%ROWTYPE;
BEGIN
  SELECT * INTO v_quote FROM public.quotes WHERE id = pid;
  RETURN jsonb_build_object('uid', v_uid, 'seller', v_quote.seller_id, 'created', v_quote.created_by,
    'assigned', v_quote.assigned_to,
    'a', public.is_admin_or_above(v_uid), 'c', public.is_coord_or_above(v_uid), 's', public.is_supervisor_or_above(v_uid),
    'se', v_quote.seller_id = v_uid, 'ce', v_quote.created_by = v_uid, 'ae', v_quote.assigned_to = v_uid,
    'guard_true', NOT (public.is_admin_or_above(v_uid) OR public.is_coord_or_above(v_uid) OR public.is_supervisor_or_above(v_uid) OR v_quote.seller_id = v_uid OR v_quote.created_by = v_uid OR v_quote.assigned_to = v_uid));
END $$;
