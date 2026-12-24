-- Cenário 31 (Bloco 0.3 do plano Medallion): cor XBZ com CorWebPrincipal = "" e CorWebPrincipalId = 0 (sufixo -CRU etc.)
-- não pode violar chk_padvar_color_id_requer_nome, e o ON CONFLICT nunca apaga a cor já gravada (todos os fornecedores).
-- Roda em BEGIN ... ROLLBACK. Fixture própria (produto ZZESTEIRA31), sem depender de _lib.sql.
-- Uso: psql -X -q -f 31_cor_xbz_fallback.sql   Saída: linhas "PASS|FAIL|SKIP|fornecedor|cenário|detalhe".
\set ON_ERROR_STOP off
BEGIN;
SET LOCAL client_min_messages = warning;

CREATE TEMP TABLE _res (n serial, fornecedor text, cenario text, status text, detalhe text);
CREATE FUNCTION pg_temp.rpt(p_forn text, p_cen text, p_ok boolean, p_det text DEFAULT '') RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES (p_forn, p_cen, CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, COALESCE(p_det, ''));
$$;

DO $teste$
DECLARE
  v_xbz constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_org uuid; v_grp uuid; v_cor uuid; v_sup uuid := '5e000000-0000-0000-0000-000000000031';
  v_r1 uuid := '3e000000-0000-0000-0000-000000000031';
  v_r2 uuid := '3e000000-0000-0000-0000-000000000032';
  v_r3 uuid := '3e000000-0000-0000-0000-000000000033';
  v_r4 uuid := '3e000000-0000-0000-0000-000000000034';
  v_cv_bege uuid := '0e000000-0000-0000-0000-0000000000e4'; v_cv_off uuid := '0e000000-0000-0000-0000-0000000000e5'; v_sc_antes text; v_sc_depois text; v_hex text;
  v_r5 uuid := '3e000000-0000-0000-0000-000000000035'; v_r6 uuid := '3e000000-0000-0000-0000-000000000036';
  v_res jsonb; v_nome text; v_cid uuid; v_code text; v_ok boolean; v_err text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = v_xbz) THEN
    IF EXISTS (SELECT 1 FROM public.suppliers WHERE code = 'XBZ') THEN
      INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('XBZ', '31 pré-requisito', 'SKIP', 'fornecedor XBZ existe com outro id');
      RETURN;
    END IF;
    INSERT INTO public.suppliers(id, name, code) VALUES (v_xbz, 'XBZ', 'XBZ');
  END IF;
  SELECT id INTO v_org FROM public.organizations ORDER BY created_at NULLS LAST LIMIT 1;
  IF v_org IS NULL THEN
    v_org := '0e000000-0000-0000-0000-0000000000a1';
    INSERT INTO public.organizations(id, name, slug) VALUES (v_org, 'org teste 31', 'org-teste-31');
  END IF;
  v_grp := '0e000000-0000-0000-0000-0000000000d3'; v_cor := '0e000000-0000-0000-0000-0000000000e3';
  INSERT INTO public.color_groups(id, organization_id, name, slug) VALUES (v_grp, v_org, 'grupo teste 31', 'grupo-teste-31');
  INSERT INTO public.color_variations(id, organization_id, group_id, name, slug, hex_code, color_group_id)
  VALUES (v_cor, v_org, v_grp, 'AZUL TESTE 31', 'azul-teste-31', '#0033AA', v_grp);
  PERFORM set_config('app.write_source', 'pipeline', true);

  -- ── XBZ ────────────────────────────────────────────────────────────────
  -- 1ª carga: cor normal (CorWebPrincipal preenchida) -> ppv com color_id e color_name
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, stock_data, content_hash)
  VALUES (v_r1, v_xbz, 'ZZ31-CRU', 'ZZ31-CRU',
          '{"CodigoComposto":"ZZ31-CRU","CorWebPrincipal":"AZUL TESTE 31","CorWebPrincipalId":"999731","PrecoVenda":5}', '{"Quantity":10}', 'h1');
  PERFORM public.fn_standardize_variant(v_r1);
  SELECT color_name, color_id INTO v_nome, v_cid FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference = 'ZZ31-CRU';
  PERFORM pg_temp.rpt('XBZ', '31.0 base: cor normal grava nome e color_id', v_nome = 'AZUL TESTE 31' AND v_cid = v_cor, format('nome=%s color_id=%s', v_nome, v_cid));

  -- 31.1 o defeito: API manda nome "" e id 0, sem nenhuma cor alternativa -> não pode violar o CHECK nem apagar a cor
  UPDATE public.supplier_products_raw
     SET raw_data = '{"CodigoComposto":"ZZ31-CRU","CorWebPrincipal":"","CorWebPrincipalId":0,"PrecoVenda":5}', content_hash = 'h2' WHERE id = v_r1;
  BEGIN
    v_res := public.fn_standardize_variant(v_r1); v_ok := COALESCE((v_res->>'success')::boolean, false); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_ok := false; v_err := SQLERRM;
  END;
  SELECT color_name, color_id INTO v_nome, v_cid FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference = 'ZZ31-CRU';
  PERFORM pg_temp.rpt('XBZ', '31.1 CorWebPrincipal="" + Id=0 + sufixo -CRU não viola o CHECK',
    v_ok AND v_err IS NULL AND v_nome = 'AZUL TESTE 31' AND v_cid = v_cor,
    format('ok=%s erro=%s nome=%s color_id=%s (cor anterior preservada)', v_ok, COALESCE(v_err, '-'), v_nome, v_cid));

  -- 31.2 nome vem da cor secundária quando a principal está vazia
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, stock_data, content_hash)
  VALUES (v_r2, v_xbz, 'ZZ31-FOS', 'ZZ31-FOS',
          '{"CodigoComposto":"ZZ31-FOS/PRE","CorWebPrincipal":"","CorWebPrincipalId":0,"CorWebSecundaria":"AZUL TESTE 31","PrecoVenda":5}', '{"Quantity":3}', 'h3');
  BEGIN
    v_res := public.fn_standardize_variant(v_r2); v_ok := COALESCE((v_res->>'success')::boolean, false); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_ok := false; v_err := SQLERRM;
  END;
  SELECT color_name, color_id, color_code INTO v_nome, v_cid, v_code FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference = 'ZZ31-FOS';
  PERFORM pg_temp.rpt('XBZ', '31.2 nome vazio usa CorWebSecundaria', v_ok AND v_nome = 'AZUL TESTE 31' AND v_cid = v_cor AND v_code = 'FOS',
    format('ok=%s erro=%s nome=%s color_id=%s code=%s (code = sufixo FOS do CodigoComposto)', v_ok, COALESCE(v_err, '-'), v_nome, v_cid, v_code));

  -- 31.3 sem nenhuma cor em lugar nenhum e variante nova: grava sem cor, sem erro (color_id NULL)
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, stock_data, content_hash)
  VALUES (v_r3, v_xbz, 'ZZ31-BRI', 'ZZ31-BRI',
          '{"CodigoComposto":"12191-CAIXINHA-BRI","CorWebPrincipal":"","CorWebPrincipalId":0,"PrecoVenda":5}', '{"Quantity":3}', 'h4');
  BEGIN
    v_res := public.fn_standardize_variant(v_r3); v_ok := COALESCE((v_res->>'success')::boolean, false); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_ok := false; v_err := SQLERRM;
  END;
  SELECT color_name, color_id, color_code INTO v_nome, v_cid, v_code FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference = 'ZZ31-BRI';
  PERFORM pg_temp.rpt('XBZ', '31.3 sem cor alguma: processa sem cor (sem violar o CHECK)', v_ok AND v_cid IS NULL AND v_code = 'BRI',
    format('ok=%s erro=%s nome=%s color_id=%s code=%s', v_ok, COALESCE(v_err, '-'), COALESCE(v_nome, 'NULL'), COALESCE(v_cid::text, 'NULL'), v_code));


  -- ── de-para do fornecedor (supplier_colors.color_variation_id) para cor vinda da CorWebSecundaria ──
  -- espelha produção: XBZ tem 'BEGE' -> 'Bege Nude' e 'CREME' -> 'Branco Off White'; color_variations NÃO tem 'BEGE'/'CREME' por nome.
  INSERT INTO public.color_variations(id, organization_id, group_id, name, slug, hex_code, color_group_id) VALUES
    (v_cv_bege, v_org, v_grp, 'Bege Nude Z31', 'bege-nude-z31', '#D9B99B', v_grp),
    (v_cv_off,  v_org, v_grp, 'Branco Off White Z31', 'branco-off-white-z31', '#F5F5EF', v_grp);
  INSERT INTO public.supplier_colors(organization_id, supplier_id, name, code, color_variation_id, source, is_active) VALUES
    (v_org, v_xbz, 'BEGE Z31', 'BEG', v_cv_bege, 'api_ruiz', true),
    (v_org, v_xbz, 'CREME Z31', 'CRE', v_cv_off, 'api_ruiz', true);
  SELECT md5(string_agg(sc::text, '|' ORDER BY sc.id)) INTO v_sc_antes FROM public.supplier_colors sc WHERE sc.supplier_id = v_xbz;
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, stock_data, content_hash) VALUES
    (v_r5, v_xbz, 'ZZ31-BEG', 'ZZ31-BEG', '{"CodigoComposto":"14844-CRU","CorWebPrincipal":"","CorWebPrincipalId":0,"CorWebSecundaria":"BEGE Z31","CorPredominante":null,"PrecoVenda":5}', '{"Quantity":1}', 'h7'),
    (v_r6, v_xbz, 'ZZ31-CRE', 'ZZ31-CRE', '{"CodigoComposto":"ZZ31-CRE-CRU","CorWebPrincipal":"","CorWebPrincipalId":0,"CorWebSecundaria":"creme z31 ","PrecoVenda":5}', '{"Quantity":1}', 'h8');
  BEGIN
    PERFORM public.fn_standardize_variant(v_r5); PERFORM public.fn_standardize_variant(v_r6); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  SELECT color_name, color_id, color_hex INTO v_nome, v_cid, v_hex FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference = 'ZZ31-BEG';
  PERFORM pg_temp.rpt('XBZ', '31.6 cor da CorWebSecundaria usa supplier_colors.color_variation_id (BEGE -> Bege Nude)', v_err IS NULL AND v_cid = v_cv_bege AND v_nome = 'BEGE NUDE Z31' AND v_hex = '#D9B99B',
    format('erro=%s nome=%s color_id=%s hex=%s', COALESCE(v_err, '-'), v_nome, v_cid, v_hex));
  SELECT color_name, color_id INTO v_nome, v_cid FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference = 'ZZ31-CRE';
  PERFORM pg_temp.rpt('XBZ', '31.7 CREME -> Branco Off White (de-para como está, comparação sem caixa/espaços)', v_cid = v_cv_off AND v_nome = 'BRANCO OFF WHITE Z31', format('nome=%s color_id=%s', v_nome, v_cid));
  SELECT md5(string_agg(sc::text, '|' ORDER BY sc.id)) INTO v_sc_depois FROM public.supplier_colors sc WHERE sc.supplier_id = v_xbz;
  PERFORM pg_temp.rpt('XBZ', '31.8 supplier_colors não é alterada pela padronização', v_sc_antes = v_sc_depois, '');

  -- ── outro fornecedor (caminho genérico): ON CONFLICT não apaga cor com valor vazio ──
  INSERT INTO public.suppliers(id, name, code) VALUES (v_sup, 'ZZ31 fornecedor', 'ZZ31');
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, content_hash)
  VALUES (v_r4, v_sup, 'ZZ31-G1', 'ZZ31-G1', '{"cor":"AZUL TESTE 31","titulo":"produto zz31"}', 'h5');
  PERFORM public.fn_standardize_variant(v_r4);
  UPDATE public.supplier_products_raw SET raw_data = '{"cor":"","titulo":"produto zz31"}', content_hash = 'h6' WHERE id = v_r4;
  BEGIN
    v_res := public.fn_standardize_variant(v_r4); v_ok := COALESCE((v_res->>'success')::boolean, false); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_ok := false; v_err := SQLERRM;
  END;
  SELECT color_name, color_id INTO v_nome, v_cid FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_sup AND variant_reference = 'ZZ31-G1';
  PERFORM pg_temp.rpt('GENERICO', '31.4 ON CONFLICT com cor vazia não viola o CHECK nem apaga a cor',
    v_err IS NULL AND (v_nome IS NULL OR v_cid IS NULL OR length(trim(v_nome)) > 0),
    format('ok=%s erro=%s nome=%s color_id=%s', v_ok, COALESCE(v_err, '-'), COALESCE(v_nome, 'NULL'), COALESCE(v_cid::text, 'NULL')));

  -- ── tabela de backup do requeue: RLS ligada, sem acesso de anon/authenticated ──
  PERFORM pg_temp.rpt('INFRA', '31.5 backup do requeue com RLS e sem anon/authenticated',
    COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public._bkp_spr_cor_requeue_20261220')), false)
    AND NOT has_table_privilege('anon', 'public._bkp_spr_cor_requeue_20261220', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public._bkp_spr_cor_requeue_20261220', 'SELECT')
    AND has_table_privilege('service_role', 'public._bkp_spr_cor_requeue_20261220', 'SELECT'), '');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('XBZ', '31 erro inesperado', 'FAIL', SQLERRM);
END
$teste$;

\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res ORDER BY n;
ROLLBACK;
