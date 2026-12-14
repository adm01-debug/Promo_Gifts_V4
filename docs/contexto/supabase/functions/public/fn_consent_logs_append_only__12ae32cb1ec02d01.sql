CREATE OR REPLACE FUNCTION public.fn_consent_logs_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'consent_logs e append-only: revogacao deve ser uma linha nova com granted=false'
      USING ERRCODE = '23514';
  END IF;

  -- DELETE: expurgo LGPD do anonymize-user (service_role) e manutencao do dono.
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') THEN
    RAISE EXCEPTION 'consent_logs e append-only: DELETE restrito ao expurgo LGPD'
      USING ERRCODE = '42501';
  END IF;

  RETURN OLD;
END;
$function$
