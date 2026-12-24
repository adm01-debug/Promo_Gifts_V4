-- Rollback de 20261222130000_quote_public_approval_portal.sql
-- Remove as tres RPCs do portal de aprovacao. Os grants saem junto com a funcao.
-- quote_approval_tokens, get_quote_token_public e submit_quote_response NAO sao
-- tocadas: existem desde 20260522113314 (SEC-009) e continuam validas.
DROP FUNCTION IF EXISTS public.mark_quote_token_viewed(text);
DROP FUNCTION IF EXISTS public.sign_quote_response(text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.get_quote_public_portal(text);