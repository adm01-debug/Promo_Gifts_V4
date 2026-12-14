CREATE OR REPLACE FUNCTION public.fn_r1_exige_acesso(p_escrita boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_papel text := COALESCE(NULLIF(NULLIF(current_setting('role', true), ''), 'none'), session_user::text);
BEGIN
  IF v_papel IN ('postgres', 'supabase_admin', 'service_role') OR COALESCE((SELECT auth.role()), '') = 'service_role' THEN
    RETURN;
  END IF;
  IF NOT COALESCE(p_escrita, false) AND (SELECT auth.uid()) IS NOT NULL AND public.is_admin() THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'forbidden: codigo Promo (R1) so para administrador (leitura) ou service_role' USING ERRCODE = '42501';
END;
$function$
