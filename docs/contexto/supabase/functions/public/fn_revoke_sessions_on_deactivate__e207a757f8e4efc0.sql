CREATE OR REPLACE FUNCTION public.fn_revoke_sessions_on_deactivate(_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _caller uuid := auth.uid();
  _target_active boolean;
  _sessions integer;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'insufficient_privilege: chamada sem usu�rio autenticado'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_supervisor_or_above(_caller) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer supervisor ou acima'
      USING ERRCODE = '42501';
  END IF;

  IF _user_id = _caller THEN
    RAISE EXCEPTION 'self_revocation_denied: use o logout em outros dispositivos'
      USING ERRCODE = '42501';
  END IF;

  SELECT is_active INTO _target_active
    FROM public.profiles WHERE user_id = _user_id;

  IF _target_active IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF _target_active IS TRUE THEN
    RAISE EXCEPTION 'target_still_active: esta fun��o s� revoga sess�o de usu�rio j� desativado'
      USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO _sessions FROM auth.sessions WHERE user_id = _user_id;

  UPDATE auth.refresh_tokens rt
     SET revoked = true
    FROM auth.sessions s
   WHERE rt.session_id = s.id
     AND s.user_id = _user_id;

  UPDATE auth.sessions
     SET refresh_token_hmac_key = NULL
   WHERE user_id = _user_id;

  PERFORM public.revoke_all_user_tokens(_user_id);

  BEGIN
    INSERT INTO public.admin_audit_log
      (user_id, action, resource_type, resource_id, status, details)
    VALUES (
      _caller,
      'session.revoke_on_deactivate',
      'user',
      _user_id::text,
      'success',
      jsonb_build_object(
        'source', 'fn_revoke_sessions_on_deactivate',
        'sessions_found', _sessions
      )
    );
  EXCEPTION WHEN others THEN
    NULL;
  END;

  RETURN jsonb_build_object('revoked', true, 'sessions_found', _sessions);
END;
$function$
