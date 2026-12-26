CREATE OR REPLACE FUNCTION public.require_mfa_for_role()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT
    -- sessão já elevada: passa
    public.current_aal() = 'aal2'
    OR
    -- quem não é supervisor+ não tem obrigação de MFA
    NOT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid()
        AND role IN ('supervisor','admin','manager')
    )
    OR
    -- exceção registrada: continua operando até cadastrar o fator
    EXISTS (
      SELECT 1 FROM public.mfa_exemptions
      WHERE user_id = auth.uid()
    );
$function$
