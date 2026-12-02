-- Migration: 20261202160200_revoke_anon_execute_submit_quote_response.sql
-- Rollback: supabase/rollbacks/20261202160200_rollback.sql
--
-- Fecha a gravacao de resposta de orcamento por qualquer portador da chave anon.
--
-- `public.submit_quote_response(_token text, _response text, _response_notes text)` e SECURITY
-- DEFINER, `SET search_path TO ''`, e grava direto em `public.quote_approval_tokens`
-- (`response`, `response_notes`, `responded_at`, `status = 'responded'`). O corpo medido em
-- producao (projeto doufsxqlfjyuvxuezpln, `pg_get_functiondef`, 2026-12-02) valida apenas
-- `_response IN ('approved','rejected')` e o estado do token — nao ha `auth.uid()`, `has_role()`
-- nem qualquer checagem de identidade.
--
-- ACL medido em producao em 2026-12-02 (`pg_proc.proacl`):
--   submit_quote_response(text,text,text) => {postgres=X/postgres,anon=X/postgres,service_role=X/postgres}
--   get_quote_token_by_value(text)        => {postgres=X/postgres,service_role=X/postgres}
--   get_quote_token_public(text)          => {postgres=X/postgres,service_role=X/postgres}
--
-- As duas funcoes de LEITURA do token do fluxo publico ja perderam `anon` (a
-- `get_quote_token_by_value` pela 20260904111000, aplicada). Ou seja: a rota publica de
-- aprovacao nao le mais token com a chave anon, mas a RPC de ESCRITA continuava aberta — a
-- revogacao foi feita pela metade. Com o grant atual, um visitante nao autenticado que obtenha
-- um token (link reenviado, historico de navegador, log) grava `approved`/`rejected` no
-- orcamento de um cliente sem nenhuma autenticacao.
--
-- Nenhum consumidor depende do grant anon: grep 2026-12-02 por `submit_quote_response` em
-- `src/`, `e2e/`, `tests/`, `scripts/`, `.github/` e `supabase/functions/` retorna apenas
-- `src/integrations/supabase/types.ts:64739` (tipo gerado). Nao ha pagina publica de resposta de
-- orcamento registrada em `src/routes/public-routes.tsx`.
--
-- O que esta migration faz:
--   * REVOKE EXECUTE de anon (unico grant indevido no ACL medido; nao havia entrada de PUBLIC);
--   * GRANT EXECUTE explicito para service_role, preservando chamadas server-side;
--   * post-check que aborta a transacao se anon ainda puder executar ou se service_role perder
--     o privilegio.
--
-- O que NAO faz, de proposito:
--   * nao altera o corpo da funcao nem a derruba (service_role segue com o fluxo);
--   * nao mexe no whitelist de `fn_auto_revoke_secdef_public_execute` — o event trigger apenas
--     REVOGA, nunca concede, entao o estado pos-migration nao se desfaz sozinho;
--   * nao toca `check_login_rate_limit` nem os `fn_super_filtro*`.

REVOKE EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) TO service_role;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.submit_quote_response(text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pos-check falhou: anon ainda executa submit_quote_response';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.submit_quote_response(text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pos-check falhou: service_role perdeu o privilegio em submit_quote_response';
  END IF;
END $$;
