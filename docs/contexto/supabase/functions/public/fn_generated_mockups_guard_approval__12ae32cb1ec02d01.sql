CREATE OR REPLACE FUNCTION public.fn_generated_mockups_guard_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_grants_approval boolean;
BEGIN
  -- service_role / postgres (sem usuário logado) não passam pela regra.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_grants_approval :=
         NEW.approval_status IN ('approved_internal', 'approved_client')
      OR NEW.approved_by_user_id IS NOT NULL
      OR NEW.approved_at IS NOT NULL;
  ELSE
    v_grants_approval :=
         (NEW.approval_status IS DISTINCT FROM OLD.approval_status
          AND NEW.approval_status IN ('approved_internal', 'approved_client'))
      OR (NEW.approved_by_user_id IS DISTINCT FROM OLD.approved_by_user_id
          AND NEW.approved_by_user_id IS NOT NULL)
      OR (NEW.approved_at IS DISTINCT FROM OLD.approved_at
          AND NEW.approved_at IS NOT NULL);
  END IF;

  IF v_grants_approval AND NOT public.is_supervisor_or_above(v_uid) THEN
    RAISE EXCEPTION 'Só supervisor ou acima pode aprovar o mockup %.', NEW.id
      USING ERRCODE = '42501',
            HINT = 'Peça a aprovação a um supervisor.';
  END IF;

  RETURN NEW;
END;
$function$
