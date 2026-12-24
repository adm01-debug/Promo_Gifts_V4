-- Rollback: 20261202160200_revoke_anon_execute_submit_quote_response.sql
-- Restaura o estado anterior: EXECUTE concedido a anon.
--
-- ATENCAO: reabre a gravacao de resposta em quote_approval_tokens por qualquer portador da chave
-- anon, sem autenticacao. Use so para reverter a migration se algum consumidor anonimo do fluxo
-- de aprovacao de orcamento for reativado.

GRANT EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) TO anon;
