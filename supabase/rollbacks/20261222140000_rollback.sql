-- Rollback de 20261222140000_public_quote_portal.sql
-- Remove as tres RPCs do portal publico (N02). Os grants saem junto com a funcao.
-- A tabela quote_approval_tokens e as RPCs get_quote_token_public/submit_quote_response
-- (20260522113314) nao sao tocadas por esta migration.
DROP FUNCTION IF EXISTS public.mark_quote_viewed(text);
DROP FUNCTION IF EXISTS public.sign_quote_public(text, text, text, text, text);
DROP FUNCTION IF EXISTS public.get_quote_public_by_token(text);