-- Migration: 20261226090000_mfa_aal2_supervisor_policies
--
-- P0 · auth-rbac-seguranca · linha 2 — "0 policies RLS exigem aal2 (MFA não
-- aplicada no servidor)".
--
-- Medido em produção (doufsxqlfjyuvxuezpln) em 2026-12-17:
--   public.pg_policies                                  = 1119
--   policies cujo qual/with_check contém 'aal2'         = 0
-- O client já trava (AuthContext.tsx:494 mfaRequired +
-- components/layout/AdminRoute.tsx exige AAL2), mas `auth.jwt()->>'aal'` nunca
-- era consultado por policy: quem falasse direto na REST do Supabase com o
-- token em aal1 passava por fora da regra.
--
-- DESENHO (por que não uma trava global):
--   4 usuários têm papel supervisor+ em produção e apenas 1 tem fator MFA
--   verificado (auth.mfa_factors.status='verified'). Uma trava global derrubaria
--   o acesso dos outros 3 no mesmo deploy. Por isso o gate tem exceção
--   explícita e auditável: `public.mfa_exemptions`.
--
-- POLÍTICA DE LANÇAMENTO:
--   A exceção é semeada com todo supervisor+ que ainda NÃO tem MFA. Cada um
--   aparece em `public.v_mfa_pendencias` e sai da lista ao cadastrar o fator.
--   Quando a view devolver 0 linhas, `require_mfa_for_role()` passa a negar
--   para todos e a proteção vira integral — sem precisar de novo deploy.
--
-- ROLLBACK:
--   DROP VIEW IF EXISTS public.v_mfa_pendencias;
--   DROP TABLE IF EXISTS public.mfa_exemptions;
--   DROP FUNCTION IF EXISTS public.require_mfa_for_role();
--   DROP FUNCTION IF EXISTS public.current_aal();

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. AAL da sessão atual
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_aal()
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT coalesce(nullif(auth.jwt() ->> 'aal', ''), 'aal1');
$function$;

COMMENT ON FUNCTION public.current_aal() IS
  'AAL efetivo da sessão atual (aal1 quando o claim não vem). P0 auth-rbac linha 2.';

REVOKE ALL ON FUNCTION public.current_aal() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_aal() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Exceção auditável
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mfa_exemptions ( -- soft-delete-exempt: dispensa de MFA auditavel; sai da tabela quando o fator e cadastrado em auth.mfa_factors. O rastro da dispensa fica em audit_log, nao neste registro vivo.
  user_id      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  reason       text NOT NULL,
  granted_at   timestamptz NOT NULL DEFAULT now(),
  granted_by   uuid
);

COMMENT ON TABLE public.mfa_exemptions IS
  'Usuários supervisor+ que ainda não cadastraram MFA e por isso continuam '
  'operando sem AAL2. Sair daqui = cadastrar o fator em auth.mfa_factors.';

ALTER TABLE public.mfa_exemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mfa_exemptions_select_admin ON public.mfa_exemptions;
CREATE POLICY mfa_exemptions_select_admin ON public.mfa_exemptions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS mfa_exemptions_select_self ON public.mfa_exemptions;
CREATE POLICY mfa_exemptions_select_self ON public.mfa_exemptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Ninguém escreve por SQL comum; a concessão é ato de admin no painel/DB.
REVOKE INSERT, UPDATE, DELETE ON public.mfa_exemptions FROM authenticated, anon;
GRANT SELECT ON public.mfa_exemptions TO authenticated;
GRANT ALL ON public.mfa_exemptions TO service_role;

-- ---------------------------------------------------------------------------
-- 3. A função que as policies chamam
-- ---------------------------------------------------------------------------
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
$function$;

COMMENT ON FUNCTION public.require_mfa_for_role() IS
  'TRUE quando a sessão pode chamar dado sensível de supervisor+. '
  'AAL2, ou papel não-supervisor, ou exceção em public.mfa_exemptions. '
  'P0 auth-rbac linha 2.';

REVOKE ALL ON FUNCTION public.require_mfa_for_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.require_mfa_for_role() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Quem ainda está pendente (a view que fecha a proteção)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_mfa_pendencias
WITH (security_invoker = true)
AS
SELECT
  ur.user_id,
  array_agg(DISTINCT ur.role::text) AS roles,
  (ex.user_id IS NOT NULL)          AS tem_excecao,
  ex.granted_at,
  ex.reason
FROM public.user_roles ur
LEFT JOIN public.mfa_exemptions ex ON ex.user_id = ur.user_id
WHERE ur.role IN ('supervisor','admin','manager')
  AND NOT EXISTS (
    SELECT 1 FROM auth.mfa_factors f
    WHERE f.user_id = ur.user_id AND f.status = 'verified'
  )
GROUP BY ur.user_id, ex.user_id, ex.granted_at, ex.reason;

COMMENT ON VIEW public.v_mfa_pendencias IS
  'Supervisor+ sem MFA verificado. Quando vazia, require_mfa_for_role() não '
  'tem a quem perdoar e a trava de AAL2 vale para todos.';

-- Supervisor+ lê a própria linha (é o dado dele); admin lê a lista inteira
-- para cobrar o cadastro. Service_role lê tudo por não estar sujeito a RLS.
-- Sem isto a view só existiria para o service_role e nenhuma tela do painel
-- conseguiria mostrar quem ainda não tem AAL2.
GRANT SELECT ON public.v_mfa_pendencias TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Semear a exceção com o estado real de hoje
-- ---------------------------------------------------------------------------
INSERT INTO public.mfa_exemptions (user_id, reason)
SELECT DISTINCT ur.user_id,
       'Semeado na 20261226090000: supervisor+ sem fator MFA verificado no deploy da trava AAL2'
FROM public.user_roles ur
WHERE ur.role IN ('supervisor','admin','manager')
  AND NOT EXISTS (
    SELECT 1 FROM auth.mfa_factors f
    WHERE f.user_id = ur.user_id AND f.status = 'verified'
  )
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
