CREATE OR REPLACE FUNCTION public.record_consent(p_kind text, p_version text, p_granted boolean, p_source text DEFAULT 'web'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_ip inet;
  v_ua text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'record_consent exige usuario autenticado' USING ERRCODE = '42501';
  END IF;

  IF p_kind IS NULL OR p_kind NOT IN ('terms', 'privacy', 'marketing', 'cookies') THEN
    RAISE EXCEPTION 'tipo de consentimento invalido: %', p_kind USING ERRCODE = '22023';
  END IF;

  IF p_version IS NULL OR length(btrim(p_version)) = 0 THEN
    RAISE EXCEPTION 'versao do documento de consentimento obrigatoria' USING ERRCODE = '22023';
  END IF;

  -- Cabeçalho do PostgREST; fora dele (psql, cron) nao existe e fica NULL.
  BEGIN
    v_ip := NULLIF(
      split_part(
        COALESCE(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ''),
        ',',
        1
      ),
      ''
    )::inet;
    v_ua := left(current_setting('request.headers', true)::jsonb ->> 'user-agent', 500);
  EXCEPTION
    WHEN others THEN
      v_ip := NULL;
      v_ua := NULL;
  END;

  INSERT INTO public.consent_logs (user_id, kind, version, granted, source, ip, user_agent)
  VALUES (
    v_user_id,
    p_kind,
    btrim(p_version),
    COALESCE(p_granted, true),
    COALESCE(NULLIF(btrim(p_source), ''), 'web'),
    v_ip,
    v_ua
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$
