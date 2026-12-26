-- Rollback: 20261226120000_rpc_publica_volta_a_responder_sem_login.sql
--
-- Reverte ao estado medido em producao em 2026-12-18 03:20 UTC, isto e,
-- `anon` sem EXECUTE nas 6 RPCs publicas. ATENCAO ao custo de rodar isto:
-- esse estado e justamente o que mantem /aprovacao/:token, /aprovar/:token e
-- /sitemap.xml devolvendo 42501 para o visitante. So rode se a liberacao de
-- `anon` for considerada um risco maior que ter os tres fluxos no ar.
--
-- `authenticated` e `service_role` nao sao tocados — a migration nao os alterou.

REVOKE EXECUTE ON FUNCTION public.get_quote_public_by_token(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_quote_viewed(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.sign_quote_public(text, text, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_quote_public_portal(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_quote_token_viewed(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_sitemap_public(integer, integer) FROM anon;

NOTIFY pgrst, 'reload schema';
