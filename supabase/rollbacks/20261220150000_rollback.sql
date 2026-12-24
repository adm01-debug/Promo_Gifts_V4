-- Rollback de 20261220150000_anon_esconde_codigo_fornecedor_v_products_public.sql
-- Devolve o estado anterior (baseline 20261208120000): anon com SELECT de tabela em v_products_public,
-- EXECUTE em get_catalog_bestseller_page e as 3 funcoes-guarda com a definicao original.
-- ATENCAO: reabre ao publico (sem login) supplier_reference, sku_promo, supplier_id, NCM/IPI,
-- sale_price, stock_quantity etc. Use so para restaurar a vitrine de um site que quebrou, e abra a
-- correcao do front antes de reaplicar a migration.
-- approved-by: adm01-debug

BEGIN;

-- REVOKE de tabela remove tambem os grants de coluna da migration; depois volta o de tabela inteira
REVOKE SELECT ON TABLE public.v_products_public FROM anon;
GRANT SELECT ON TABLE public.v_products_public TO anon;

GRANT EXECUTE ON FUNCTION public.get_catalog_bestseller_page(text, integer, integer) TO anon;

-- guardas: desfaz a substituicao e exige voltar EXATAMENTE a definicao do baseline (md5)
DO $guards$
DECLARE
  _def text;
  _new text;
BEGIN
  _def := replace(pg_get_functiondef('public.fn_assert_public_contract()'::regprocedure), E'\r', '');
  IF position('anon_SEM_codigo_fornecedor' IN _def) > 0 THEN
    _new := replace(_def,
      '''anon_grant_vpp=''||anon_vpp FROM base' || E'\n'
      || '  UNION ALL SELECT ''anon_SEM_codigo_fornecedor'', CASE WHEN NOT (has_column_privilege(''anon'',''public.v_products_public'',''supplier_reference'',''SELECT'') OR has_column_privilege(''anon'',''public.v_products_public'',''sku_promo'',''SELECT'')) THEN ''PASS'' ELSE ''FAIL'' END, ''anon_le_codigo_fornecedor='' || (has_column_privilege(''anon'',''public.v_products_public'',''supplier_reference'',''SELECT'') OR has_column_privilege(''anon'',''public.v_products_public'',''sku_promo'',''SELECT''))::text FROM base;',
      '''anon_grant_vpp=''||anon_vpp FROM base;');
    _new := replace(_new,
      'has_any_column_privilege(''anon'',''public.v_products_public'',''SELECT'')',
      'has_table_privilege(''anon'',''public.v_products_public'',''SELECT'')');
    IF md5(_new) <> 'ba2f26dffae488989f9871a5ab2c8e9d' THEN
      RAISE EXCEPTION 'rollback fn_assert_public_contract: definicao nao voltou ao baseline';
    END IF;
    EXECUTE _new;
  END IF;

  _def := replace(pg_get_functiondef('public.fn_run_smoke_tests()'::regprocedure), E'\r', '');
  IF position('anon_sem_codigo_fornecedor_v_products_public' IN _def) > 0 THEN
    _new := replace(_def,
      '  RETURN QUERY SELECT ''anon_sem_codigo_fornecedor_v_products_public''::text,' || E'\n'
      || '    CASE WHEN NOT has_column_privilege(''anon'',''public.v_products_public'',''supplier_reference'',''SELECT'')' || E'\n'
      || '          AND NOT has_column_privilege(''anon'',''public.v_products_public'',''sku_promo'',''SELECT'')' || E'\n'
      || '          AND NOT has_function_privilege(''anon'',''public.get_catalog_bestseller_page(text,integer,integer)'',''execute'')' || E'\n'
      || '         THEN ''✅ PASS''' || E'\n'
      || '         ELSE ''❌ FAIL: anon voltou a ler o codigo do fornecedor (supplier_reference/sku_promo/mais vendidos)'' END;' || E'\n'
      || '  RETURN QUERY SELECT ''anon_secdef_fns_blocked''::text,',
      '  RETURN QUERY SELECT ''anon_secdef_fns_blocked''::text,');
    _new := replace(_new,
      'has_any_column_privilege(''anon'',''public.v_products_public'',''SELECT'')',
      'has_table_privilege(''anon'',''public.v_products_public'',''SELECT'')');
    IF md5(_new) <> '8a56388e1d8aec1399d5da584e454677' THEN
      RAISE EXCEPTION 'rollback fn_run_smoke_tests: definicao nao voltou ao baseline';
    END IF;
    EXECUTE _new;
  END IF;

  _def := replace(pg_get_functiondef('public.fn_verify_anon_catalog_grants()'::regprocedure), E'\r', '');
  IF position('(5c)' IN _def) > 0 THEN
    _new := replace(_def,
      '  -- (5c) anon nao le o codigo/identificacao do fornecedor em v_products_public (regra do dono 10/12/2026).' || E'\n'
      || '  RETURN QUERY' || E'\n'
      || '  SELECT ''public.v_products_public.''||c.col, ''view_column''::text,' || E'\n'
      || '         ''VAZAMENTO: anon le coluna do codigo/identificacao do fornecedor''::text' || E'\n'
      || '  FROM (VALUES (''supplier_reference''),(''sku_promo''),(''supplier_id''),(''supplier_product_url'')) c(col)' || E'\n'
      || '  WHERE to_regclass(''public.v_products_public'') IS NOT NULL' || E'\n'
      || '    AND has_column_privilege(''anon'',''public.v_products_public'',c.col,''SELECT'');' || E'\n'
      || '  RETURN QUERY' || E'\n'
      || '  SELECT ''public.get_catalog_bestseller_page'', ''function''::text,' || E'\n'
      || '         ''VAZAMENTO: anon executa a pagina de mais vendidos (devolve a linha inteira da view)''::text' || E'\n'
      || '  WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname=''get_catalog_bestseller_page'' AND pronamespace=''public''::regnamespace)' || E'\n'
      || '    AND has_function_privilege(''anon'',' || E'\n'
      || '          (SELECT oid FROM pg_proc WHERE proname=''get_catalog_bestseller_page'' AND pronamespace=''public''::regnamespace LIMIT 1),''EXECUTE'');' || E'\n'
      || E'\n'
      || '  -- (6) Views criticas devem ser SECURITY DEFINER (security_invoker=false).',
      '  -- (6) Views criticas devem ser SECURITY DEFINER (security_invoker=false).');
    _new := replace(_new,
      '(''fn_product_active_for_rls'')',
      '(''get_catalog_bestseller_page''),' || E'\n' || '               (''fn_product_active_for_rls'')');
    IF md5(_new) <> '9c7858ee87b5640d50d6e68155fc0a97' THEN
      RAISE EXCEPTION 'rollback fn_verify_anon_catalog_grants: definicao nao voltou ao baseline';
    END IF;
    EXECUTE _new;
  END IF;
END
$guards$;

NOTIFY pgrst, 'reload schema';

COMMIT;
