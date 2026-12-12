-- Migration: 20261209000001_step_up_fecha_escrita_direta
-- Órfãos de segurança (lote seguranca-2, família step-up): fecha o bypass do 2º fator de ações sensíveis.
--
-- Rollback: supabase/rollbacks/20261209000001_rollback.sql
-- (devolve INSERT/UPDATE e as policies *_insert_own/_update_own, volta as funções para INVOKER, devolve
--  EXECUTE das legadas e remove trigger/FK. Reabre o bypass — só em emergência.)
--
-- CAUSA (lido no banco de produção em 2026-12-09, NÃO explorado em teste):
--  a) authenticated tem INSERT/UPDATE em step_up_challenges e step_up_tokens, e as policies
--     step_up_challenges_insert_own / _update_own / step_up_tokens_insert_own / _update_own só conferem
--     user_id = auth.uid(), sem restringir colunas. As RPCs do fluxo vivo eram SECURITY INVOKER e dependiam
--     dessas policies. Um usuário com papel dev podia inserir o próprio desafio já com password_verified=true
--     e otp_verified=true (ou o próprio token, com hash que ele escolhe, pois step_up_tokens.challenge_id não
--     tinha FK) e passar em consume_step_up_token sem senha nem OTP.
--  b) mark_step_up_password_verified (e a legada verify_step_up_password, DEFINER) marcam password_verified
--     SEM validar senha e são executáveis por authenticated: qualquer usuário pulava o 1º fator chamando a
--     RPC direto no PostgREST.
--  c) funções legadas (step_up_token_create, start_step_up_challenge, generate_step_up_challenge,
--     step_up_challenge_create/verify) sem consumidor e executáveis por authenticated.
--
-- O QUE FAZ:
--  1. Fluxo vivo passa a SECURITY DEFINER (search_path fixo com pg_temp; guardas auth.uid()/is_dev dentro,
--     corpo igual ao vivo): request_step_up_challenge, verify_step_up_otp, consume_step_up_token,
--     step_up_token_revoke, revoke_user_step_up. `extensions` entra no search_path porque digest() e
--     gen_random_bytes() moram em `extensions` (o search_path anterior só tinha `public`). Em
--     verify_step_up_otp a coluna expires_at passa a ser qualificada (RETURNS TABLE tem o mesmo nome).
--  2. mark_step_up_password_verified(uuid, uuid): nova assinatura, só service_role. A edge step-up-verify
--     valida a senha (signInWithPassword) e chama a RPC com o client service_role e o user.id já autenticado.
--     A versão de 1 argumento fica (não se apaga), sem EXECUTE para authenticated, marcada LEGADO.
--  3. Legadas sem uso: REVOKE EXECUTE de PUBLIC/anon/authenticated + COMMENT 'LEGADO' (não são apagadas).
--  4. step_up_challenges / step_up_tokens / step_up_audit_log: REVOKE INSERT, UPDATE de authenticated e
--     DROP das 4 policies de escrita própria. Ficam SELECT próprio e os DELETEs existentes.
--  5. Gatilho BEFORE INSERT/UPDATE em step_up_challenges: segunda barreira, rejeita mudança de
--     otp_verified/password_verified/consumed por quem não é postgres/service_role/supabase_admin (42501).
--  6. FK step_up_tokens.challenge_id -> step_up_challenges(id) ON DELETE CASCADE (tabelas vazias em
--     produção na medição: 0 desafios, 0 tokens; CASCADE porque os crons de limpeza apagam desafios
--     expirados).
--
-- ORDEM DE DEPLOY: aplicar esta migration (db-apply-migration.yml) e logo em seguida deployar a edge
-- step-up-verify (deploy-edge-functions.yml, function_name=step-up-verify). Entre os dois passos a etapa
-- "verify_password" da edge antiga falha (EXECUTE revogado). Produção não tem desafio nem token hoje.

-- ---------------------------------------------------------------------------
-- 1) Fluxo vivo: SECURITY DEFINER
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_step_up_challenge(
  _action public.step_up_action,
  _target_ref text DEFAULT NULL::text,
  _ip inet DEFAULT NULL::inet,
  _user_agent text DEFAULT NULL::text
)
RETURNS TABLE(challenge_id uuid, otp_plain text, expires_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  _uid UUID := auth.uid();
  _otp TEXT;
  _otp_h TEXT;
  _cid UUID;
  _exp TIMESTAMPTZ;
  _recent_count INT;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized: no session';
  END IF;

  IF NOT public.is_dev(_uid) THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, ip_address, user_agent)
    VALUES (_uid, _action, _target_ref, 'unauthorized', _ip, _user_agent);
    RAISE EXCEPTION 'forbidden: dev role required';
  END IF;

  SELECT count(*) INTO _recent_count
  FROM public.step_up_challenges c
  WHERE c.user_id = _uid AND c.created_at > (now() - interval '1 hour');

  IF _recent_count >= 5 THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, ip_address, user_agent)
    VALUES (_uid, _action, _target_ref, 'rate_limited', _ip, _user_agent);
    RAISE EXCEPTION 'rate_limited: too many step-up requests';
  END IF;

  _otp := lpad((floor(random() * 1000000))::int::text, 6, '0');
  _otp_h := encode(digest(_otp || _uid::text, 'sha256'), 'hex');
  _exp := now() + interval '5 minutes';

  INSERT INTO public.step_up_challenges(user_id, action, target_ref, otp_hash, expires_at, ip_address, user_agent)
  VALUES (_uid, _action, _target_ref, _otp_h, _exp, _ip, _user_agent)
  RETURNING id INTO _cid;

  INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id, ip_address, user_agent)
  VALUES (_uid, _action, _target_ref, 'challenge_requested', _cid, _ip, _user_agent);

  RETURN QUERY SELECT _cid, _otp, _exp;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_step_up_otp(_challenge_id uuid, _otp text)
RETURNS TABLE(token text, expires_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  _uid UUID := auth.uid();
  _row RECORD;
  _otp_h TEXT;
  _token TEXT;
  _token_h TEXT;
  _tid UUID;
  _exp TIMESTAMPTZ;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;

  SELECT * INTO _row FROM public.step_up_challenges c
  WHERE c.id = _challenge_id AND c.user_id = _uid AND c.consumed = false AND c.expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.step_up_audit_log(user_id, event_type, challenge_id, metadata)
    VALUES (_uid, 'failed', _challenge_id, '{"reason":"challenge_not_found_or_expired"}'::jsonb);
    RAISE EXCEPTION 'invalid_or_expired_challenge';
  END IF;

  IF NOT _row.password_verified THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id, metadata)
    VALUES (_uid, _row.action, _row.target_ref, 'failed', _challenge_id, '{"reason":"password_not_verified"}'::jsonb);
    RAISE EXCEPTION 'password_not_verified_first';
  END IF;

  IF _row.attempts >= _row.max_attempts THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id, metadata)
    VALUES (_uid, _row.action, _row.target_ref, 'failed', _challenge_id, '{"reason":"max_attempts"}'::jsonb);
    RAISE EXCEPTION 'max_attempts_exceeded';
  END IF;

  _otp_h := encode(digest(_otp || _uid::text, 'sha256'), 'hex');

  IF _otp_h <> _row.otp_hash THEN
    UPDATE public.step_up_challenges SET attempts = attempts + 1 WHERE id = _challenge_id;
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id, metadata)
    VALUES (_uid, _row.action, _row.target_ref, 'failed', _challenge_id, jsonb_build_object('reason','wrong_otp','attempt', _row.attempts + 1));
    RAISE EXCEPTION 'invalid_otp';
  END IF;

  _token := encode(gen_random_bytes(32), 'hex');
  _token_h := encode(digest(_token, 'sha256'), 'hex');
  _exp := now() + interval '5 minutes';

  INSERT INTO public.step_up_tokens(user_id, action, target_ref, token_hash, challenge_id, expires_at)
  VALUES (_uid, _row.action, _row.target_ref, _token_h, _challenge_id, _exp)
  RETURNING id INTO _tid;

  UPDATE public.step_up_challenges
    SET otp_verified = true, consumed = true
    WHERE id = _challenge_id;

  INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id, token_id)
  VALUES (_uid, _row.action, _row.target_ref, 'otp_verified', _challenge_id, _tid);
  INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, challenge_id, token_id)
  VALUES (_uid, _row.action, _row.target_ref, 'token_issued', _challenge_id, _tid);

  RETURN QUERY SELECT _token, _exp;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_step_up_token(
  _token text,
  _expected_action public.step_up_action,
  _expected_target text DEFAULT NULL::text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  _uid UUID := auth.uid();
  _token_h TEXT;
  _row RECORD;
BEGIN
  IF _uid IS NULL THEN RETURN false; END IF;
  IF _token IS NULL OR length(_token) < 32 THEN RETURN false; END IF;

  IF NOT public.is_dev(_uid) THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'unauthorized', '{"reason":"role_lost_at_consume"}'::jsonb);
    RETURN false;
  END IF;

  _token_h := encode(digest(_token, 'sha256'), 'hex');

  SELECT * INTO _row FROM public.step_up_tokens
  WHERE token_hash = _token_h AND user_id = _uid AND consumed = false AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'failed', '{"reason":"token_invalid_or_expired"}'::jsonb);
    RETURN false;
  END IF;

  IF _row.action <> _expected_action THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, token_id, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'failed', _row.id, jsonb_build_object('reason','action_mismatch','expected',_expected_action,'got',_row.action));
    RETURN false;
  END IF;

  IF _expected_target IS NOT NULL AND _row.target_ref IS DISTINCT FROM _expected_target THEN
    INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, token_id, metadata)
    VALUES (_uid, _expected_action, _expected_target, 'failed', _row.id, '{"reason":"target_mismatch"}'::jsonb);
    RETURN false;
  END IF;

  UPDATE public.step_up_tokens SET consumed = true, consumed_at = now() WHERE id = _row.id;

  INSERT INTO public.step_up_audit_log(user_id, action, target_ref, event_type, token_id)
  VALUES (_uid, _expected_action, _expected_target, 'token_consumed', _row.id);

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.step_up_token_revoke(_token_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.step_up_tokens SET consumed = true, consumed_at = now()
  WHERE id = _token_id AND user_id = auth.uid();
END
$$;

CREATE OR REPLACE FUNCTION public.revoke_user_step_up(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_supervisor_or_above(auth.uid()) THEN RAISE EXCEPTION 'Permission denied'; END IF;
  UPDATE public.step_up_tokens SET consumed = true, consumed_at = now() WHERE user_id = _user_id AND consumed = false;
END
$$;

-- EXECUTE explícito: authenticated e service_role; nunca PUBLIC/anon.
REVOKE EXECUTE ON FUNCTION public.request_step_up_challenge(public.step_up_action, text, inet, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.verify_step_up_otp(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.consume_step_up_token(text, public.step_up_action, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.step_up_token_revoke(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.revoke_user_step_up(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_step_up_challenge(public.step_up_action, text, inet, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_step_up_otp(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_step_up_token(text, public.step_up_action, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.step_up_token_revoke(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_user_step_up(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Senha: marcação só pela edge (service_role), com o user.id já autenticado
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_step_up_password_verified(_challenge_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

REVOKE EXECUTE ON FUNCTION public.mark_step_up_password_verified(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_step_up_password_verified(uuid, uuid) TO service_role;
COMMENT ON FUNCTION public.mark_step_up_password_verified(uuid, uuid) IS
  'Marca o 1º fator (senha) do step-up. Só service_role: a edge step-up-verify valida a senha com signInWithPassword e informa o user.id. Nunca liberar a authenticated.';

-- ---------------------------------------------------------------------------
-- 3) Versões antigas/legadas: sem EXECUTE para o app (não são apagadas)
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.mark_step_up_password_verified(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.verify_step_up_password(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.start_step_up_challenge(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_step_up_challenge(public.step_up_action, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.step_up_challenge_create(public.step_up_action, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.step_up_challenge_verify(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.step_up_token_create(uuid) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.mark_step_up_password_verified(uuid) IS
  'LEGADO (2026-12-09): não valida senha e o chamador era o próprio usuário. Substituída por mark_step_up_password_verified(uuid, uuid), só service_role. Não usar.';
COMMENT ON FUNCTION public.verify_step_up_password(uuid, text) IS
  'LEGADO (2026-12-09): ignora _password_attempt e só marca password_verified. Sem consumidor; EXECUTE revogado. Não usar.';
COMMENT ON FUNCTION public.start_step_up_challenge(text, text) IS
  'LEGADO (2026-12-09): atalho antigo, quebrado (otp_hash NOT NULL e action enum). Fluxo vivo: request_step_up_challenge. EXECUTE revogado.';
COMMENT ON FUNCTION public.generate_step_up_challenge(public.step_up_action, text) IS
  'LEGADO (2026-12-09): família step_up_challenge_* antiga (hash crypt, OTP nunca devolvido). Fluxo vivo: request_step_up_challenge. EXECUTE revogado.';
COMMENT ON FUNCTION public.step_up_challenge_create(public.step_up_action, text) IS
  'LEGADO (2026-12-09): wrapper de generate_step_up_challenge. Fluxo vivo: request_step_up_challenge. EXECUTE revogado.';
COMMENT ON FUNCTION public.step_up_challenge_verify(uuid, text) IS
  'LEGADO (2026-12-09): verifica OTP em hash crypt que o fluxo vivo não usa. Fluxo vivo: verify_step_up_otp. EXECUTE revogado.';
COMMENT ON FUNCTION public.step_up_token_create(uuid) IS
  'LEGADO (2026-12-09): emissão antiga de token; fluxo vivo emite o token dentro de verify_step_up_otp. EXECUTE revogado.';

-- ---------------------------------------------------------------------------
-- 4) Tabelas: sem escrita direta pelo app
-- ---------------------------------------------------------------------------
REVOKE INSERT, UPDATE ON public.step_up_challenges FROM authenticated, anon;
REVOKE INSERT, UPDATE ON public.step_up_tokens FROM authenticated, anon;
REVOKE INSERT, UPDATE ON public.step_up_audit_log FROM authenticated, anon;

DROP POLICY IF EXISTS step_up_challenges_insert_own ON public.step_up_challenges;
DROP POLICY IF EXISTS step_up_challenges_update_own ON public.step_up_challenges;
DROP POLICY IF EXISTS step_up_tokens_insert_own ON public.step_up_tokens;
DROP POLICY IF EXISTS step_up_tokens_update_own ON public.step_up_tokens;

-- ---------------------------------------------------------------------------
-- 5) Segunda barreira: flags de verificação só mudam por papel de confiança
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.step_up_challenges_guard_flags()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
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
$$;

REVOKE EXECUTE ON FUNCTION public.step_up_challenges_guard_flags() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_step_up_challenges_guard_flags ON public.step_up_challenges;
CREATE TRIGGER trg_step_up_challenges_guard_flags
  BEFORE INSERT OR UPDATE ON public.step_up_challenges
  FOR EACH ROW EXECUTE FUNCTION public.step_up_challenges_guard_flags();

-- ---------------------------------------------------------------------------
-- 6) FK token -> desafio
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.step_up_tokens'::regclass
      AND conname = 'step_up_tokens_challenge_id_fkey'
  ) THEN
    ALTER TABLE public.step_up_tokens
      ADD CONSTRAINT step_up_tokens_challenge_id_fkey
      FOREIGN KEY (challenge_id) REFERENCES public.step_up_challenges(id) ON DELETE CASCADE;
  END IF;
END
$$;
