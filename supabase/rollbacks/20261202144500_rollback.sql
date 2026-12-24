-- Rollback: 20261202144500_fn_revoke_sessions_on_deactivate.sql
--
-- Remove a função. Com ela fora, o fluxo de desativação volta a NÃO encerrar as
-- sessões do usuário desativado: funcionário desligado segue logado até o
-- refresh token expirar. Só rode se a chamada na edge `manage-users` tiver sido
-- revertida junto, senão a action `update_profile` passa a logar falha de
-- revogação em toda desativação.
--
-- A função é nova nesta migration — não havia nada com este nome antes
-- (`to_regprocedure` conferido em 2026-12-02). Então o rollback é o DROP.

DROP FUNCTION IF EXISTS public.fn_revoke_sessions_on_deactivate(uuid);

DO $postcondition$
BEGIN
  IF to_regprocedure('public.fn_revoke_sessions_on_deactivate(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: a função ainda existe';
  END IF;
END;
$postcondition$;
