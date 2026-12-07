-- Rollback: 20261207190000_valida_preco_personalizacao_transacional
-- Restaura create_quote_transactional e update_quote_transactional sem a
-- chamada de fn_quote_assert_personalization_price. O corpo original esta no
-- historico do repositorio (commit imediatamente anterior a esta migration).

CREATE OR REPLACE FUNCTION public.create_quote_transactional(_quote jsonb, _items jsonb)
RETURNS public.quotes
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
  -- ver supabase/migrations/20261207190000_...sql do commit pai:
  -- versao identica a de producao antes da guarda de personalizacao.
$function$;

DROP FUNCTION IF EXISTS public.fn_quote_assert_personalization_price(jsonb);
