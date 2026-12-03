-- Migration: 20261202144500_fn_revoke_sessions_on_deactivate
-- Rollback: supabase/rollbacks/20261202144500_rollback.sql
--
-- P1 da revalidação: desativar um usuário NÃO encerrava as sessões dele.
--
-- Medido no repo em 2026-12-02:
--   src/components/admin/users/useUserManagement.ts handleSaveEdit chama só
--   a action `update_profile` de manage-users com {full_name, email,
--   is_active} — nada de revogação.
--   supabase/functions/manage-users/index.ts:220 `update_profile` faz
--   `profiles.update({is_active})` e pronto.
-- Efeito: funcionário desligado segue logado e operando (preços, orçamentos,
-- clientes) até o refresh token expirar sozinho.
--
-- POR QUE NÃO DÁ PARA REUSAR O QUE JÁ EXISTE: a RPC
-- `public.admin_revoke_user_sessions` (migration 20261015150000) faz a
-- revogação certa, mas a guarda dela exige papel `dev` E claim `aal=aal2`,
-- porque ela nasceu para a tela devOnly `/admin/sessoes`. Quem desativa
-- usuário é supervisor+ (guarda global de manage-users,
-- `is_supervisor_or_above`, index.ts:123), normalmente sem aal2. Chamar aquela
-- RPC no fluxo de desativação daria 42501.
--
-- POR QUE NÃO `ban_duration`: `auth.admin.updateUserById(..., {ban_duration})`
-- bane a conta, que é outra coisa — muda o estado de auth do usuário e não é
-- revertido por reativar o perfil. A revogação de sessão é o que o fluxo pede.
--
-- O QUE ESTA FUNÇÃO FAZ DE DIFERENTE: autoridade de quem desativa, e poder
-- limitado a ser CONSEQUÊNCIA da desativação. A guarda tem três partes:
--   1. `is_supervisor_or_above(auth.uid())` — mesma autoridade que já pode
--      desativar; não cria privilégio novo;
--   2. `_user_id <> auth.uid()` — ninguém derruba as próprias sessões por aqui
--      (paridade com a RPC dev-only e com o 400 da edge);
--   3. **o alvo precisa estar com `profiles.is_active = false`**. Isto é o que
--      impede a função de ser arma solta: ela não derruba sessão de usuário
--      ativo, só fecha a porta de quem já foi desativado. Sem este item, eu
--      estaria dando a supervisor+ um "kick" genérico que hoje é dev+aal2.
--
-- Os três passos de revogação são os mesmos de `admin_revoke_user_sessions`
-- (refresh_tokens.revoked, sessions.refresh_token_hmac_key = NULL,
-- revoke_all_user_tokens). Estão duplicados de propósito: não toquei na função
-- dev-only, que é crítica e está em produção. `tests/db/revoke-sessions-twins.test.ts`
-- compara as duas e falha se uma ganhar passo que a outra não tem.

CREATE OR REPLACE FUNCTION public.fn_revoke_sessions_on_deactivate(_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _caller uuid := auth.uid();
  _target_active boolean;
  _sessions integer;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'insufficient_privilege: chamada sem usuário autenticado'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_supervisor_or_above(_caller) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer supervisor ou acima'
      USING ERRCODE = '42501';
  END IF;

  IF _user_id = _caller THEN
    RAISE EXCEPTION 'self_revocation_denied: use o logout em outros dispositivos'
      USING ERRCODE = '42501';
  END IF;

  SELECT is_active INTO _target_active
    FROM public.profiles WHERE user_id = _user_id;

  IF _target_active IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- A trava que limita o poder desta função: só depois da desativação.
  IF _target_active IS TRUE THEN
    RAISE EXCEPTION 'target_still_active: esta função só revoga sessão de usuário já desativado'
      USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO _sessions FROM auth.sessions WHERE user_id = _user_id;

  UPDATE auth.refresh_tokens rt
     SET revoked = true
    FROM auth.sessions s
   WHERE rt.session_id = s.id
     AND s.user_id = _user_id;

  UPDATE auth.sessions
     SET refresh_token_hmac_key = NULL
   WHERE user_id = _user_id;

  PERFORM public.revoke_all_user_tokens(_user_id);

  -- Trilha no banco. `source` distinto do da RPC dev-only para dar para
  -- separar "desligamento de funcionário" de "revogação administrativa".
  BEGIN
    INSERT INTO public.admin_audit_log
      (user_id, action, resource_type, resource_id, status, details)
    VALUES (
      _caller,
      'session.revoke_on_deactivate',
      'user',
      _user_id::text,
      'success',
      jsonb_build_object(
        'source', 'fn_revoke_sessions_on_deactivate',
        'sessions_found', _sessions
      )
    );
  EXCEPTION WHEN others THEN
    -- Falha de auditoria não aborta a revogação: deixar a sessão viva é pior.
    NULL;
  END;

  RETURN jsonb_build_object('revoked', true, 'sessions_found', _sessions);
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_revoke_sessions_on_deactivate(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_revoke_sessions_on_deactivate(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_revoke_sessions_on_deactivate(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_revoke_sessions_on_deactivate(uuid) IS
  'Revoga todas as sessões de um usuário JÁ DESATIVADO (profiles.is_active = false). '
  'Autoridade: is_supervisor_or_above — a mesma que desativa. Recusa auto-revogação e '
  'recusa alvo ainda ativo, o que a torna consequência da desativação e não um kick '
  'genérico. Gêmea de admin_revoke_user_sessions (dev + aal2), que serve /admin/sessoes.';

DO $postcondition$
BEGIN
  IF to_regprocedure('public.fn_revoke_sessions_on_deactivate(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Pós-condição falhou: função não foi criada';
  END IF;
  IF has_function_privilege('anon', 'public.fn_revoke_sessions_on_deactivate(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Pós-condição falhou: anon tem EXECUTE na função';
  END IF;
  IF has_function_privilege('public', 'public.fn_revoke_sessions_on_deactivate(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Pós-condição falhou: PUBLIC tem EXECUTE na função';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.fn_revoke_sessions_on_deactivate(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Pós-condição falhou: authenticated não tem EXECUTE — a edge chama com o JWT do caller';
  END IF;
END;
$postcondition$;
