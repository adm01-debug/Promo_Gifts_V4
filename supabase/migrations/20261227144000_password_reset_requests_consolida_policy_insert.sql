-- Migration: 20261227144000_password_reset_requests_consolida_policy_insert
-- Rollback: supabase/rollbacks/20261227144000_rollback.sql
--
-- Consolida o INSERT de public.password_reset_requests em uma unica policy (prr_insert_validated).
-- Remove a policy permissiva redundante "Anyone can request a password reset" (WITH CHECK true),
-- que tornava sem efeito as validacoes da prr_insert_validated (policies permissivas se somam).
-- A tela de login nao depende dela: o fluxo anonimo usa RPC (ver usePasswordResetRequests.ts).
--
-- Guardas: so remove se a policy existir com WITH CHECK 'true' e se a prr_insert_validated existir.
-- Nao altera grants, colunas nem as demais policies.

DO $mig$
DECLARE
  v_wc text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.password_reset_requests'::regclass AND polname = 'prr_insert_validated' AND polcmd = 'a'
  ) THEN
    RAISE EXCEPTION 'abortado: prr_insert_validated (INSERT) nao existe; a tabela ficaria sem validacao de insert';
  END IF;

  SELECT pg_get_expr(polwithcheck, polrelid) INTO v_wc
  FROM pg_policy
  WHERE polrelid = 'public.password_reset_requests'::regclass
    AND polname = 'Anyone can request a password reset' AND polcmd = 'a';

  IF v_wc IS NULL THEN
    RAISE NOTICE 'ja removida: policy "Anyone can request a password reset" nao existe; nada a fazer';
  ELSIF v_wc <> 'true' THEN
    RAISE EXCEPTION 'abortado: policy "Anyone can request a password reset" mudou (WITH CHECK = %); revisar', v_wc;
  ELSE
    DROP POLICY "Anyone can request a password reset" ON public.password_reset_requests;
  END IF;
END
$mig$;
