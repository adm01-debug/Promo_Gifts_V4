CREATE OR REPLACE FUNCTION public.mark_step_up_password_verified(_challenge_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _row RECORD;
BEGIN
  -- GUARD: só a edge step-up-verify (client service_role) chama; ela já validou a senha.
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;
  IF _user_id IS NULL OR NOT public.is_dev(_user_id) THEN
    RETURN false;
  END IF;

  SELECT * INTO _row FROM public.step_up_challenges
  WHERE id = _challenge_id AND user_id = _user_id AND consumed = false AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.step_up_challenges SET password_verified = true WHERE id = _challenge_id;

  INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id)
  VALUES (_user_id, _row.action, _row.target_ref, 'password_verified', _challenge_id);

  RETURN true;
END;
$function$
