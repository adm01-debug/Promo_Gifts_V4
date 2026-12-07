-- Rollback de 20261207120000_public_quote_portal
--
-- Remove apenas o que esta migration criou. quote_approval_tokens,
-- get_quote_token_public e submit_quote_response NAO sao tocadas (sao
-- anteriores e seguem em uso pelo funil de vendas).

DROP FUNCTION IF EXISTS public.sign_quote_public(text, text, text, text, text);
DROP FUNCTION IF EXISTS public.get_quote_public_by_token(text);

DO $$
BEGIN
  IF to_regprocedure('public.sign_quote_public(text,text,text,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'rollback 20261207120000: sign_quote_public ainda existe';
  END IF;
  IF to_regprocedure('public.get_quote_public_by_token(text)') IS NOT NULL THEN
    RAISE EXCEPTION 'rollback 20261207120000: get_quote_public_by_token ainda existe';
  END IF;
  RAISE NOTICE '✓ [rollback 20261207120000] funcoes do portal publico removidas.';
END;
$$;
