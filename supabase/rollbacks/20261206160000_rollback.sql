-- Rollback de 20261206160000_quote_approval_public_flow
--
-- As tres funcoes sao novas (sem definicao anterior no historico de migracoes:
-- create_quote_approval_link, get_quote_approval_summary e mark_quote_approval_viewed).
-- A tabela public.quote_approval_tokens existe desde 20260522113314 e fica intacta,
-- com os tokens ja gravados preservados.

DROP FUNCTION IF EXISTS public.create_quote_approval_link(uuid, text, text, integer);
DROP FUNCTION IF EXISTS public.get_quote_approval_summary(text);
DROP FUNCTION IF EXISTS public.mark_quote_approval_viewed(text);
