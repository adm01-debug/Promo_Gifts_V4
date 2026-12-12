-- Esconde o codigo do FORNECEDOR de quem nao tem login (papel anon) em v_products_public.
-- Rollback: supabase/rollbacks/20261220150000_rollback.sql
-- approved-by: adm01-debug
--
--
-- Regra do dono (10/12/2026, decisao "I", 01-REGRAS-DE-NEGOCIO.md): sistemas internos mostram os
-- dois codigos (Promo e fornecedor); quem nao tem login ve so o codigo da Promo.
--
-- Causa: v_products_public (SECURITY DEFINER, 182 colunas) e legivel por anon com GRANT de tabela
-- inteira (baseline 20261208120000, linha 122122) e expoe supplier_reference, sku_promo, supplier_id,
-- supplier_product_url, NCM/IPI, bitrix_product_id, sale_price, stock_quantity etc. O RPC
-- get_catalog_bestseller_page (SECURITY DEFINER, RETURNS SETOF v_products_public, `SELECT vp.*`) tem
-- EXECUTE para anon (baseline 122131) e devolve a linha inteira por fora do GRANT da view.
--
-- Correcao (opcao A do doc 23-VISAO-PUBLICA-CODIGO-FORNECEDOR.md, "recorte por credencial", mesmo
-- padrao de products em 20260610122350_p0_seguranca_02_products_grants_por_coluna_anon.sql):
--   1. REVOKE SELECT de tabela de anon em v_products_public (limpa tambem grants de coluna antigos);
--   2. GRANT SELECT por coluna a anon: so as 38 colunas de vitrine (lista abaixo). Coluna nova na view
--      nasce SEM acesso anonimo (fail-closed);
--   3. REVOKE EXECUTE de anon em get_catalog_bestseller_page. Nenhum chamador anonimo existe: o unico
--      chamador e src/hooks/products/useProductsLightweight.ts:223 (rota autenticada). Por isso nao ha
--      "versao segura" da RPC nesta PR;
--   4. guardas do proprio banco que exigiam GRANT de tabela/EXECUTE de anon passam a refletir a regra
--      (fn_assert_public_contract, fn_run_smoke_tests, fn_verify_anon_catalog_grants).
-- authenticated e service_role NAO mudam (app dos vendedores continua lendo supplier_reference).
--
-- NAO escondido, de proposito: `sku`. O Site Promo Brindes (v_site_products_public -> "Cod.", busca por
-- SKU, orcamento, JSON-LD) e o Site Premium dependem dele, e em varios fornecedores sku = codigo do
-- fornecedor. Fechar o `sku` exige o codigo publico proprio da Promo (R1, PR #4909) e a troca nos
-- sites; fica como pendencia registrada na PR. sku_promo e identico a sku (CHECK
-- chk_products_sku_promo_equals_sku) e nenhum leitor anonimo o usa: sai da lista.
--
-- v_site_products_public (security_invoker=true) le v_products_public com a credencial do anon:
-- todas as colunas que ela referencia estao na lista (conferido no precondition e no teste).
--
-- Colunas liberadas a anon (38):
--   id, name, sku, slug, primary_image_url, primary_image_fallback_url, set_image_url, og_image_url,
--   images, category_id, main_category_id, short_description, description, ai_title, ai_summary,
--   ai_description, brand, min_quantity, is_new, is_featured, is_bestseller, is_kit,
--   allows_personalization, has_commercial_packaging, has_gift_box, colors, materials, dimensions,
--   width_cm, height_cm, length_cm, capacity_ml, weight_g, created_at, is_active, color_swatches
--   (36 = v_site_products_public) + dimensions_display (Site Premium) + updated_at (sitemap do Site).
--
-- Trava de deriva: as 3 funcoes-guarda sao reescritas por substituicao pontual sobre a definicao
-- viva. So seguem se md5(pg_get_functiondef) for exatamente o do baseline 20261208120000 (ou se ja
-- tiverem o ajuste); qualquer outra versao viva aborta a migration. Conferir antes de aplicar (so
-- leitura):
--   SELECT proname, md5(replace(pg_get_functiondef(oid), E'\r', ''))
--   FROM pg_proc WHERE pronamespace = 'public'::regnamespace
--     AND proname IN ('fn_assert_public_contract','fn_run_smoke_tests','fn_verify_anon_catalog_grants');
--   esperado: ba2f26dffae488989f9871a5ab2c8e9d / 8a56388e1d8aec1399d5da584e454677 /
--             9c7858ee87b5640d50d6e68155fc0a97
--
-- Verificacao pos-apply (so leitura):
--   SELECT count(*) FROM pg_attribute WHERE attrelid='public.v_products_public'::regclass AND attnum>0
--     AND NOT attisdropped AND has_column_privilege('anon', attrelid, attnum, 'SELECT');           -- 38
--   SELECT has_column_privilege('anon','public.v_products_public','supplier_reference','SELECT'); -- false
--   SELECT has_function_privilege('anon','public.get_catalog_bestseller_page(text,integer,integer)','EXECUTE'); -- false
--   SELECT * FROM public.fn_verify_anon_catalog_grants();  -- sem linha de v_products_public / bestseller

DO $precondition$
DECLARE
  _safe text[] := ARRAY[
    'id','name','sku','slug','primary_image_url','primary_image_fallback_url','set_image_url',
    'og_image_url','images','category_id','main_category_id','short_description','description',
    'ai_title','ai_summary','ai_description','brand','min_quantity','is_new','is_featured',
    'is_bestseller','is_kit','allows_personalization','has_commercial_packaging','has_gift_box',
    'colors','materials','dimensions','width_cm','height_cm','length_cm','capacity_ml','weight_g',
    'created_at','is_active','color_swatches','dimensions_display','updated_at'];
  _missing text;
BEGIN
  IF to_regclass('public.v_products_public') IS NULL
     OR to_regclass('public.v_site_products_public') IS NULL
     OR to_regprocedure('public.get_catalog_bestseller_page(text,integer,integer)') IS NULL
     OR to_regprocedure('public.fn_assert_public_contract()') IS NULL
     OR to_regprocedure('public.fn_run_smoke_tests()') IS NULL
     OR to_regprocedure('public.fn_verify_anon_catalog_grants()') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: v_products_public, v_site_products_public, get_catalog_bestseller_page ou as 3 funcoes-guarda nao existem';
  END IF;

  SELECT string_agg(s, ', ') INTO _missing
  FROM unnest(_safe) s
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_attribute a
    WHERE a.attrelid = 'public.v_products_public'::regclass AND a.attnum > 0
      AND NOT a.attisdropped AND a.attname = s);
  IF _missing IS NOT NULL THEN
    RAISE EXCEPTION 'Precondition failed: colunas inexistentes em v_products_public: %', _missing;
  END IF;

  -- o app dos vendedores nao pode perder a leitura de tabela inteira
  IF NOT has_table_privilege('authenticated', 'public.v_products_public', 'SELECT') THEN
    RAISE EXCEPTION 'Precondition failed: authenticated ja nao tem SELECT de tabela em v_products_public';
  END IF;
END
$precondition$;

-- 1) anon deixa de ter SELECT de tabela (REVOKE de tabela tambem remove grants de coluna anteriores)
REVOKE SELECT ON TABLE public.v_products_public FROM anon;

-- 2) anon passa a ler so as colunas de vitrine
GRANT SELECT (
  id, name, sku, slug, primary_image_url, primary_image_fallback_url, set_image_url, og_image_url,
  images, category_id, main_category_id, short_description, description, ai_title, ai_summary,
  ai_description, brand, min_quantity, is_new, is_featured, is_bestseller, is_kit,
  allows_personalization, has_commercial_packaging, has_gift_box, colors, materials, dimensions,
  width_cm, height_cm, length_cm, capacity_ml, weight_g, created_at, is_active, color_swatches,
  dimensions_display, updated_at
) ON TABLE public.v_products_public TO anon;

-- 3) a pagina de mais vendidos devolve a linha inteira da view: fecha para anon
REVOKE EXECUTE ON FUNCTION public.get_catalog_bestseller_page(text, integer, integer) FROM anon;

-- 4) guardas do banco: trocam "anon com GRANT de tabela/EXECUTE" por "anon com alguma coluna / sem
--    coluna do fornecedor". Substituicao pontual sobre a definicao viva, com trava de deriva.
DO $guards$
DECLARE
  _def text;
  _new text;
  _md5 text;
BEGIN
  -- fn_assert_public_contract -------------------------------------------------------------
  _def := replace(pg_get_functiondef('public.fn_assert_public_contract()'::regprocedure), E'\r', '');
  _md5 := md5(_def);
  IF _md5 = 'ba2f26dffae488989f9871a5ab2c8e9d' THEN
    _new := replace(_def,
      'has_table_privilege(''anon'',''public.v_products_public'',''SELECT'')',
      'has_any_column_privilege(''anon'',''public.v_products_public'',''SELECT'')');
    _new := replace(_new,
      '''anon_grant_vpp=''||anon_vpp FROM base;',
      '''anon_grant_vpp=''||anon_vpp FROM base' || E'\n'
      || '  UNION ALL SELECT ''anon_SEM_codigo_fornecedor'', CASE WHEN NOT (has_column_privilege(''anon'',''public.v_products_public'',''supplier_reference'',''SELECT'') OR has_column_privilege(''anon'',''public.v_products_public'',''sku_promo'',''SELECT'')) THEN ''PASS'' ELSE ''FAIL'' END, ''anon_le_codigo_fornecedor='' || (has_column_privilege(''anon'',''public.v_products_public'',''supplier_reference'',''SELECT'') OR has_column_privilege(''anon'',''public.v_products_public'',''sku_promo'',''SELECT''))::text FROM base;');
    IF _new = _def OR position('anon_SEM_codigo_fornecedor' IN _new) = 0
       OR position('has_any_column_privilege' IN _new) = 0 THEN
      RAISE EXCEPTION 'fn_assert_public_contract: substituicao nao aplicou';
    END IF;
    EXECUTE _new;
  ELSIF position('anon_SEM_codigo_fornecedor' IN _def) = 0 THEN
    RAISE EXCEPTION 'fn_assert_public_contract derivou do baseline 20261208120000 (md5 vivo %); reauditar antes de reescrever', _md5;
  END IF;

  -- fn_run_smoke_tests --------------------------------------------------------------------
  _def := replace(pg_get_functiondef('public.fn_run_smoke_tests()'::regprocedure), E'\r', '');
  _md5 := md5(_def);
  IF _md5 = '8a56388e1d8aec1399d5da584e454677' THEN
    _new := replace(_def,
      'has_table_privilege(''anon'',''public.v_products_public'',''SELECT'')',
      'has_any_column_privilege(''anon'',''public.v_products_public'',''SELECT'')');
    _new := replace(_new,
      '  RETURN QUERY SELECT ''anon_secdef_fns_blocked''::text,',
      '  RETURN QUERY SELECT ''anon_sem_codigo_fornecedor_v_products_public''::text,' || E'\n'
      || '    CASE WHEN NOT has_column_privilege(''anon'',''public.v_products_public'',''supplier_reference'',''SELECT'')' || E'\n'
      || '          AND NOT has_column_privilege(''anon'',''public.v_products_public'',''sku_promo'',''SELECT'')' || E'\n'
      || '          AND NOT has_function_privilege(''anon'',''public.get_catalog_bestseller_page(text,integer,integer)'',''execute'')' || E'\n'
      || '         THEN ''✅ PASS''' || E'\n'
      || '         ELSE ''❌ FAIL: anon voltou a ler o codigo do fornecedor (supplier_reference/sku_promo/mais vendidos)'' END;' || E'\n'
      || '  RETURN QUERY SELECT ''anon_secdef_fns_blocked''::text,');
    IF _new = _def OR position('anon_sem_codigo_fornecedor_v_products_public' IN _new) = 0
       OR position('has_any_column_privilege' IN _new) = 0 THEN
      RAISE EXCEPTION 'fn_run_smoke_tests: substituicao nao aplicou';
    END IF;
    EXECUTE _new;
  ELSIF position('anon_sem_codigo_fornecedor_v_products_public' IN _def) = 0 THEN
    RAISE EXCEPTION 'fn_run_smoke_tests derivou do baseline 20261208120000 (md5 vivo %); reauditar antes de reescrever', _md5;
  END IF;

  -- fn_verify_anon_catalog_grants ---------------------------------------------------------
  _def := replace(pg_get_functiondef('public.fn_verify_anon_catalog_grants()'::regprocedure), E'\r', '');
  _md5 := md5(_def);
  IF _md5 = '9c7858ee87b5640d50d6e68155fc0a97' THEN
    -- (2) get_catalog_bestseller_page deixa de ser EXECUTE obrigatorio de anon
    _new := replace(_def,
      '(''get_catalog_bestseller_page''),' || E'\n' || '               (''fn_product_active_for_rls'')',
      '(''fn_product_active_for_rls'')');
    -- (5c) novo: anon NAO le coluna do fornecedor nem executa a pagina de mais vendidos
    _new := replace(_new,
      '  -- (6) Views criticas devem ser SECURITY DEFINER (security_invoker=false).',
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
      || '  -- (6) Views criticas devem ser SECURITY DEFINER (security_invoker=false).');
    IF _new = _def OR position('(5c)' IN _new) = 0
       OR position('(''get_catalog_bestseller_page''),' IN _new) > 0 THEN
      RAISE EXCEPTION 'fn_verify_anon_catalog_grants: substituicao nao aplicou';
    END IF;
    EXECUTE _new;
  ELSIF position('(5c)' IN _def) = 0 THEN
    RAISE EXCEPTION 'fn_verify_anon_catalog_grants derivou do baseline 20261208120000 (md5 vivo %); reauditar antes de reescrever', _md5;
  END IF;
END
$guards$;

-- pos-checagem: aborta a transacao se o resultado nao for o esperado
DO $postcheck$
DECLARE
  _safe text[] := ARRAY[
    'id','name','sku','slug','primary_image_url','primary_image_fallback_url','set_image_url',
    'og_image_url','images','category_id','main_category_id','short_description','description',
    'ai_title','ai_summary','ai_description','brand','min_quantity','is_new','is_featured',
    'is_bestseller','is_kit','allows_personalization','has_commercial_packaging','has_gift_box',
    'colors','materials','dimensions','width_cm','height_cm','length_cm','capacity_ml','weight_g',
    'created_at','is_active','color_swatches','dimensions_display','updated_at'];
  _extra text;
  _lost text;
BEGIN
  SELECT string_agg(a.attname, ', ') INTO _extra
  FROM pg_attribute a
  WHERE a.attrelid = 'public.v_products_public'::regclass AND a.attnum > 0 AND NOT a.attisdropped
    AND has_column_privilege('anon', a.attrelid, a.attnum, 'SELECT')
    AND a.attname <> ALL (_safe);
  IF _extra IS NOT NULL THEN
    RAISE EXCEPTION 'Postcheck failed: anon ainda le colunas fora da lista: %', _extra;
  END IF;

  SELECT string_agg(s, ', ') INTO _lost
  FROM unnest(_safe) s
  WHERE NOT has_column_privilege('anon', 'public.v_products_public', s, 'SELECT');
  IF _lost IS NOT NULL THEN
    RAISE EXCEPTION 'Postcheck failed: anon perdeu colunas de vitrine: %', _lost;
  END IF;

  IF has_table_privilege('anon', 'public.v_products_public', 'SELECT') THEN
    RAISE EXCEPTION 'Postcheck failed: anon ainda tem SELECT de tabela em v_products_public';
  END IF;
  IF has_function_privilege('anon', 'public.get_catalog_bestseller_page(text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Postcheck failed: anon ainda executa get_catalog_bestseller_page';
  END IF;
  IF NOT has_table_privilege('anon', 'public.v_site_products_public', 'SELECT') THEN
    RAISE EXCEPTION 'Postcheck failed: anon perdeu SELECT em v_site_products_public';
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.v_products_public', 'SELECT')
     OR NOT has_function_privilege('authenticated', 'public.get_catalog_bestseller_page(text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Postcheck failed: authenticated perdeu acesso a v_products_public/get_catalog_bestseller_page';
  END IF;
END
$postcheck$;

NOTIFY pgrst, 'reload schema';
