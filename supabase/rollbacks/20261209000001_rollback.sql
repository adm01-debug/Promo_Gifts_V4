-- Rollback de 20261209000001_step_up_fecha_escrita_direta.
-- ATENÇÃO: reabre o bypass do step-up (usuário dev escreve desafio/token direto). Só em emergência.
-- Ordem: FK e gatilho saem, escrita direta e policies voltam, EXECUTE das legadas volta, funções do fluxo
-- vivo voltam a SECURITY INVOKER (corpo da versão anterior à migration, search_path = public).
-- Se a edge step-up-verify já foi redeployada para a versão nova, redeploye a anterior junto.

BEGIN;

ALTER TABLE public.step_up_tokens DROP CONSTRAINT IF EXISTS step_up_tokens_challenge_id_fkey;

DROP TRIGGER IF EXISTS trg_step_up_challenges_guard_flags ON public.step_up_challenges;
DROP FUNCTION IF EXISTS public.step_up_challenges_guard_flags();

GRANT INSERT, UPDATE ON public.step_up_challenges TO authenticated;
GRANT INSERT, UPDATE ON public.step_up_tokens TO authenticated;
GRANT INSERT, UPDATE ON public.step_up_audit_log TO authenticated;

DROP POLICY IF EXISTS step_up_challenges_insert_own ON public.step_up_challenges;
CREATE POLICY step_up_challenges_insert_own ON public.step_up_challenges
  FOR INSERT TO authenticated
  WITH CHECK (( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id);
DROP POLICY IF EXISTS step_up_challenges_update_own ON public.step_up_challenges;
CREATE POLICY step_up_challenges_update_own ON public.step_up_challenges
  FOR UPDATE TO authenticated
  USING ((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) AND (consumed = false) AND (expires_at > now()))
  WITH CHECK (( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id);
DROP POLICY IF EXISTS step_up_tokens_insert_own ON public.step_up_tokens;
CREATE POLICY step_up_tokens_insert_own ON public.step_up_tokens
  FOR INSERT TO authenticated
  WITH CHECK (( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id);
DROP POLICY IF EXISTS step_up_tokens_update_own ON public.step_up_tokens;
CREATE POLICY step_up_tokens_update_own ON public.step_up_tokens
  FOR UPDATE TO authenticated
  USING ((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id) AND (consumed = false) AND (expires_at > now()))
  WITH CHECK (( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id);

GRANT EXECUTE ON FUNCTION public.mark_step_up_password_verified(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_step_up_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_step_up_challenge(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_step_up_challenge(public.step_up_action, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.step_up_challenge_create(public.step_up_action, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.step_up_challenge_verify(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.step_up_token_create(uuid) TO authenticated;
COMMENT ON FUNCTION public.mark_step_up_password_verified(uuid) IS NULL;
COMMENT ON FUNCTION public.verify_step_up_password(uuid, text) IS NULL;
COMMENT ON FUNCTION public.start_step_up_challenge(text, text) IS NULL;
COMMENT ON FUNCTION public.generate_step_up_challenge(public.step_up_action, text) IS NULL;
COMMENT ON FUNCTION public.step_up_challenge_create(public.step_up_action, text) IS NULL;
COMMENT ON FUNCTION public.step_up_challenge_verify(uuid, text) IS NULL;
COMMENT ON FUNCTION public.step_up_token_create(uuid) IS NULL;

DROP FUNCTION IF EXISTS public.mark_step_up_password_verified(uuid, uuid);

-- Fluxo vivo volta a SECURITY INVOKER (ALTER preserva corpo e grants).
ALTER FUNCTION public.request_step_up_challenge(public.step_up_action, text, inet, text) SECURITY INVOKER;
ALTER FUNCTION public.request_step_up_challenge(public.step_up_action, text, inet, text) SET search_path = public;
ALTER FUNCTION public.verify_step_up_otp(uuid, text) SECURITY INVOKER;
ALTER FUNCTION public.verify_step_up_otp(uuid, text) SET search_path = public;
ALTER FUNCTION public.consume_step_up_token(text, public.step_up_action, text) SECURITY INVOKER;
ALTER FUNCTION public.consume_step_up_token(text, public.step_up_action, text) SET search_path = public;
ALTER FUNCTION public.step_up_token_revoke(uuid) SECURITY INVOKER;
ALTER FUNCTION public.step_up_token_revoke(uuid) SET search_path = public;
ALTER FUNCTION public.revoke_user_step_up(uuid) SECURITY INVOKER;
ALTER FUNCTION public.revoke_user_step_up(uuid) SET search_path = public;

COMMIT;
