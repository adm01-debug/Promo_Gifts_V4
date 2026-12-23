-- Resgatado de volume Docker orfao (esquema 5a0791ad036b); NAO e migration.
-- Itens: FUNCTION:_dbg
-- Bancos de origem (exemplos): bf60e23e6f71/dbg (+0)

CREATE FUNCTION public._dbg() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  RETURN jsonb_build_object('uid', v_uid, 'cfg', current_setting('test.uid', true),
    'admin', public.is_admin_or_above(v_uid), 'coord', public.is_coord_or_above(v_uid),
    'sup', public.is_supervisor_or_above(v_uid),
    'seller', (SELECT seller_id FROM public.quotes WHERE id='aaaaaaaa-0000-0000-0000-000000000001'),
    'created', (SELECT created_by FROM public.quotes WHERE id='aaaaaaaa-0000-0000-0000-000000000001'),
    'assigned', (SELECT assigned_to FROM public.quotes WHERE id='aaaaaaaa-0000-0000-0000-000000000001'),
    'seller_eq', (SELECT seller_id FROM public.quotes WHERE id='aaaaaaaa-0000-0000-0000-000000000001') = v_uid);
END $$;
