-- Prova da volta da 20270102151000: depois de desfazer, a visitante sem login nao enxerga
-- catalogo interno, nao executa rotina que le dado, e a quem entra no sistema tudo continua legivel.
-- Roda no banco de ensaio (estrutura real, sem dado): psql -v ON_ERROR_STOP=1 -f este arquivo.
\set ON_ERROR_STOP on
BEGIN;

DO $prova$
DECLARE
  v_erro text;
BEGIN
  SET LOCAL ROLE anon;

  BEGIN
    PERFORM count(*) FROM public.product_variants;
    RAISE EXCEPTION 'FALHOU: visitante leu product_variants';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM count(*) FROM public.v_compras_catalogo;
    RAISE EXCEPTION 'FALHOU: visitante leu v_compras_catalogo';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.get_product_variants_with_prices(NULL::uuid, 1);
    RAISE EXCEPTION 'FALHOU: visitante executou get_product_variants_with_prices';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF has_column_privilege('anon', 'public.product_variants', 'supplier_sku', 'SELECT')
     OR has_column_privilege('anon', 'public.product_variants', 'CodigoXbz', 'SELECT')
     OR has_column_privilege('anon', 'public.product_variants', 'supplier_external_id', 'SELECT')
     OR has_column_privilege('anon', 'public.product_variants', 'attributes', 'SELECT')
     OR has_column_privilege('anon', 'public.product_variants', 'sku_promo', 'SELECT') THEN
    RAISE EXCEPTION 'FALHOU: visitante le coluna interna de product_variants';
  END IF;

  IF has_function_privilege('anon', 'public.get_colecao_publica(text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.magazine_recipient_open(text,text,text,text,text,text,text,text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHOU: visitante executa rotina de link publico';
  END IF;

  RESET ROLE;

  -- quem entra no sistema continua lendo
  SET LOCAL ROLE authenticated;
  PERFORM count(*) FROM public.product_variants;
  PERFORM count(*) FROM public.v_compras_catalogo;
  RESET ROLE;

  RAISE NOTICE 'PASSOU: visitante fechada e usuario logado lendo';
END
$prova$;

ROLLBACK;
