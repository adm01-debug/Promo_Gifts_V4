CREATE OR REPLACE FUNCTION public.step_up_challenges_guard_flags()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Funções DEFINER do fluxo rodam como postgres; a edge usa service_role.
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.otp_verified OR NEW.password_verified OR NEW.consumed THEN
      RAISE EXCEPTION 'step_up_challenges: flags de verificação só pelo fluxo de step-up'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.otp_verified IS DISTINCT FROM OLD.otp_verified
     OR NEW.password_verified IS DISTINCT FROM OLD.password_verified
     OR NEW.consumed IS DISTINCT FROM OLD.consumed THEN
    RAISE EXCEPTION 'step_up_challenges: flags de verificação só pelo fluxo de step-up'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$
