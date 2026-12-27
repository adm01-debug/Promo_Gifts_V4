-- Cenário 21 (Bloco 0.2 do plano Medallion): estoque XBZ ponta a ponta, opção A (Bronze -> Prata -> Ouro).
--   * fn_standardize_variant (bloco XBZ) lê stock_data.Quantity (depois QtdDisponivel/QtdDisponivelExibicao,
--     depois QuantidadeDisponivel) em vez de só o resíduo QuantidadeDisponivel;
--   * fn_xbz_stock_fast_sync_v3 propaga Bronze -> Prata -> Ouro (VSS + product_variants), fecha o stock_status
--     no Bronze, refaz color_swatches dos produtos alterados e na 2ª execução devolve tudo 0.
-- Roda em BEGIN ... ROLLBACK (nada fica gravado). Fixture própria (produto ZZESTEIRA21), sem depender de _lib.sql.
-- Uso: run.sh <banco> 21_estoque_xbz_opcao_a.sql   (ou: psql -X -q -f 21_estoque_xbz_opcao_a.sql)
-- Saída: linhas "PASS|FAIL|SKIP|fornecedor|cenário|detalhe".
\set ON_ERROR_STOP off
BEGIN;
SET LOCAL client_min_messages = warning;
SET LOCAL statement_timeout = '600s';

CREATE TEMP TABLE _res (n serial, fornecedor text, cenario text, status text, detalhe text);
CREATE FUNCTION pg_temp.rpt(p_cen text, p_ok boolean, p_det text DEFAULT '') RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('XBZ', p_cen, CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, COALESCE(p_det, ''));
$$;

DO $teste$
DECLARE
  v_xbz constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_org uuid; v_cat uuid; v_prod uuid;
  v_va uuid := '2e000000-0000-0000-0000-00000000000a';
  v_vb uuid := '2e000000-0000-0000-0000-00000000000b';
  v_vc uuid := '2e000000-0000-0000-0000-00000000000c';
  v_vi uuid := '2e000000-0000-0000-0000-00000000000d';   -- variante INATIVA
  v_ra uuid := '3e000000-0000-0000-0000-00000000000a';
  v_rb uuid := '3e000000-0000-0000-0000-00000000000b';
  v_rc uuid := '3e000000-0000-0000-0000-00000000000c';
  v_ri uuid := '3e000000-0000-0000-0000-00000000000d';
  v_cor uuid; v_grp uuid;
  v_r jsonb; v_r2 jsonb; v_n int; v_txt text; v_sw jsonb; v_sync_antes timestamptz; v_sync_depois timestamptz;
  v_locked text[]; v_ppv int; v_vss int; v_vssm int; v_pv int; v_status text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = v_xbz) THEN
    IF EXISTS (SELECT 1 FROM public.suppliers WHERE code = 'XBZ') THEN
      INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('XBZ', '21 pré-requisito', 'SKIP', 'fornecedor XBZ existe com outro id; fn_standardize_variant só trata o id fixo');
      RETURN;
    END IF;
    INSERT INTO public.suppliers(id, name, code) VALUES (v_xbz, 'XBZ', 'XBZ');
  END IF;
  SELECT id INTO v_org FROM public.organizations ORDER BY created_at NULLS LAST LIMIT 1;
  IF v_org IS NULL THEN
    v_org := '0e000000-0000-0000-0000-0000000000a1';
    INSERT INTO public.organizations(id, name, slug) VALUES (v_org, 'org teste 21', 'org-teste-21');
  END IF;
  SELECT id INTO v_cat FROM public.categories LIMIT 1;
  IF v_cat IS NULL THEN
    v_cat := '0e000000-0000-0000-0000-0000000000c1';
    INSERT INTO public.categories(id, name, slug, organization_id) VALUES (v_cat, 'cat teste 21', 'cat-teste-21', v_org);
  END IF;

  -- uma cor canônica para os swatches (a variante precisa de color_id)
  SELECT id INTO v_cor FROM public.color_variations LIMIT 1;
  IF v_cor IS NULL THEN
    v_grp := '0e000000-0000-0000-0000-0000000000d1'; v_cor := '0e000000-0000-0000-0000-0000000000e1';
    INSERT INTO public.color_groups(id, organization_id, name, slug) VALUES (v_grp, v_org, 'grupo teste 21', 'grupo-teste-21');
    INSERT INTO public.color_variations(id, organization_id, group_id, name, slug, hex_code, color_group_id)
    VALUES (v_cor, v_org, v_grp, 'cor teste 21', 'cor-teste-21', '#112233', v_grp);
  END IF;

  -- origem de escrita da esteira (como o cron): não cria trava falsa em locked_fields
  PERFORM set_config('app.write_source', 'pipeline', true);

  v_prod := '1e000000-0000-0000-0000-000000000021';
  INSERT INTO public.products(id, organization_id, name, sku, sku_promo, category_id, supplier_id, supplier_reference, is_active)
  VALUES (v_prod, v_org, 'ZZESTEIRA21 produto', 'ZZESTEIRA21', 'ZZESTEIRA21', v_cat, v_xbz, 'ZZ21', true);
  INSERT INTO public.product_variants(id, product_id, sku, name, attributes, is_active, supplier_sku, stock_quantity, color_id, color_name)
  VALUES (v_va, v_prod, 'ZZESTEIRA21-A', 'a', '{}', true, 'ZZ21-A', 222075, v_cor, 'cor teste 21'),
         (v_vb, v_prod, 'ZZESTEIRA21-B', 'b', '{}', true, 'ZZ21-B', 40, v_cor, 'cor teste 21'),
         (v_vc, v_prod, 'ZZESTEIRA21-C', 'c', '{}', true, 'ZZ21-C', 70, v_cor, 'cor teste 21'),
         (v_vi, v_prod, 'ZZESTEIRA21-I', 'i', '{}', false, 'ZZ21-I', 0, v_cor, 'cor teste 21');
  INSERT INTO public.variant_supplier_sources(organization_id, variant_id, supplier_id, supplier_sku, quantity, stock_main_warehouse, cost_price)
  VALUES (v_org, v_va, v_xbz, 'ZZ21-A', 222075, 222075, 5), (v_org, v_vb, v_xbz, 'ZZ21-B', 40, 40, 5),
         (v_org, v_vc, v_xbz, 'ZZ21-C', 70, 70, 5), (v_org, v_vi, v_xbz, 'ZZ21-I', 0, 0, 5);
  -- Bronze: A = caso real (Quantity 843241 x QuantidadeDisponivel 222075); B = Quantity JSON null; C = Quantity 0; I = variante inativa
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, variant_id, raw_data, stock_data, content_hash, stock_status)
  VALUES (v_ra, v_xbz, 'ZZ21-A', 'ZZ21-A', v_va, '{"CodigoComposto":"ZZ21-A","QuantidadeDisponivel":222075,"PrecoVenda":5,"CorWebPrincipal":"AZUL"}', '{"Quantity":843241}', 'h', 'pending'),
         (v_rb, v_xbz, 'ZZ21-B', 'ZZ21-B', v_vb, '{"CodigoComposto":"ZZ21-B","QuantidadeDisponivel":40,"PrecoVenda":5,"CorWebPrincipal":"AZUL"}', '{"Quantity":null}', 'h', 'pending'),
         (v_rc, v_xbz, 'ZZ21-C', 'ZZ21-C', v_vc, '{"CodigoComposto":"ZZ21-C","QuantidadeDisponivel":70,"PrecoVenda":5,"CorWebPrincipal":"AZUL"}', '{"Quantity":0}', 'h', 'pending'),
         (v_ri, v_xbz, 'ZZ21-I', 'ZZ21-I', v_vi, '{"CodigoComposto":"ZZ21-I","QuantidadeDisponivel":0,"PrecoVenda":5,"CorWebPrincipal":"AZUL"}', '{"Quantity":500}', 'h', 'pending');
  UPDATE public.supplier_products_raw SET stock_synced_at = '2026-06-10 00:00:00+00' WHERE id IN (v_ra, v_rb, v_rc, v_ri);
  -- Prata: o padronizador roda de verdade (fn_standardize_variant) para cada linha
  PERFORM public.fn_standardize_variant(x) FROM unnest(ARRAY[v_ra, v_rb, v_rc, v_ri]) x;
  UPDATE public.produtos_padronizacao_variantes SET variant_id = CASE raw_id WHEN v_ra THEN v_va WHEN v_rb THEN v_vb WHEN v_rc THEN v_vc WHEN v_ri THEN v_vi END
   WHERE raw_id IN (v_ra, v_rb, v_rc, v_ri);

  -- 21.1 padronizador: Quantity (843241) vence o resíduo QuantidadeDisponivel (222075)
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_ra;
  PERFORM pg_temp.rpt('21.1 fn_standardize_variant lê stock_data.Quantity', v_ppv = 843241, 'Prata=' || COALESCE(v_ppv::text, 'null') || ' esperado 843241 (resíduo 222075)');
  -- 21.2 Quantity JSON null cai no campo antigo (nunca vira zero por engano)
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_rb;
  PERFORM pg_temp.rpt('21.2 padronizador com Quantity null usa o fallback', v_ppv = 40, 'Prata=' || COALESCE(v_ppv::text, 'null') || ' esperado 40');
  -- 21.3 fallbacks da API v6: QtdDisponivel=0 com Exibicao "8.044" vale 8044; só QtdDisponivel vale ele mesmo
  UPDATE public.supplier_products_raw SET stock_data = NULL, raw_data = raw_data || '{"QtdDisponivel":0,"QtdDisponivelExibicao":"8.044"}' WHERE id = v_rc;
  PERFORM public.fn_standardize_variant(v_rc);
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_rc;
  PERFORM pg_temp.rpt('21.3 padronizador: QtdDisponivel=0 + Exibicao 8.044', v_ppv = 8044, 'Prata=' || COALESCE(v_ppv::text, 'null') || ' esperado 8044');
  UPDATE public.supplier_products_raw SET stock_data = '{"Quantity":0}', raw_data = raw_data - 'QtdDisponivel' - 'QtdDisponivelExibicao' WHERE id = v_rc;
  PERFORM public.fn_standardize_variant(v_rc);
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_rc;
  PERFORM pg_temp.rpt('21.3b padronizador: Quantity 0 legítimo zera', v_ppv = 0, 'Prata=' || COALESCE(v_ppv::text, 'null') || ' esperado 0');

  -- estado "antes" do sync (a Prata acima já refletiu o padronizador; o Ouro ainda tem o valor velho)
  SELECT stock_synced_at INTO v_sync_antes FROM public.supplier_products_raw WHERE id = v_ra;
  UPDATE public.supplier_products_raw SET stock_data = '{"Quantity":null}' WHERE id = v_rb;
  UPDATE public.products SET color_swatches = '[]'::jsonb WHERE id = v_prod;

  -- 21.4 sync: Bronze -> Prata -> Ouro
  v_r := public.fn_xbz_stock_fast_sync_v3(v_xbz);
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_ra;
  SELECT quantity, stock_main_warehouse INTO v_vss, v_vssm FROM public.variant_supplier_sources WHERE variant_id = v_va AND supplier_id = v_xbz;
  SELECT stock_quantity INTO v_pv FROM public.product_variants WHERE id = v_va;
  PERFORM pg_temp.rpt('21.4 Prata = VSS.quantity = VSS.stock_main = Ouro = Quantity',
    v_ppv = 843241 AND v_vss = 843241 AND v_vssm = 843241 AND v_pv = 843241,
    format('prata=%s vss=%s vss_main=%s ouro=%s esperado 843241; retorno=%s', v_ppv, v_vss, v_vssm, v_pv, v_r));
  -- 21.5 carimbos de estoque (colunas novas) preenchidos
  SELECT count(*) INTO v_n FROM public.produtos_padronizacao_variantes WHERE raw_id = v_ra AND stock_synced_at IS NOT NULL;
  SELECT count(*) INTO v_ppv FROM public.variant_supplier_sources WHERE variant_id = v_va AND supplier_id = v_xbz AND stock_synced_at IS NOT NULL;
  PERFORM pg_temp.rpt('21.5 stock_synced_at na Prata e no VSS', v_n = 1 AND v_ppv = 1, format('prata=%s vss=%s', v_n, v_ppv));
  -- 21.6 Quantity JSON null não zera nada (Prata, VSS, Ouro mantêm o valor de antes)
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_rb;
  SELECT quantity INTO v_vss FROM public.variant_supplier_sources WHERE variant_id = v_vb AND supplier_id = v_xbz;
  SELECT stock_quantity INTO v_pv FROM public.product_variants WHERE id = v_vb;
  PERFORM pg_temp.rpt('21.6 Quantity null não zera estoque', v_ppv = 40 AND v_vss = 40 AND v_pv = 40, format('prata=%s vss=%s ouro=%s esperado 40/40/40', v_ppv, v_vss, v_pv));
  -- 21.7 variante INATIVA não recebe estoque (Ouro nem VSS)
  SELECT quantity INTO v_vss FROM public.variant_supplier_sources WHERE variant_id = v_vi AND supplier_id = v_xbz;
  SELECT stock_quantity INTO v_pv FROM public.product_variants WHERE id = v_vi;
  PERFORM pg_temp.rpt('21.7 variante inativa não recebe estoque', v_vss = 0 AND v_pv = 0, format('vss=%s ouro=%s esperado 0/0 (Bronze tem 500)', v_vss, v_pv));
  -- 21.8 Bronze fechado e carimbado (o stock_synced_at da XBZ estava parado em 2026-06-10)
  SELECT stock_status::text, stock_synced_at INTO v_status, v_sync_depois FROM public.supplier_products_raw WHERE id = v_ra;
  PERFORM pg_temp.rpt('21.8 Bronze stock_status=processed e stock_synced_at carimbado', v_status = 'processed' AND v_sync_depois > v_sync_antes, format('status=%s synced_at antes=%s depois=%s', v_status, v_sync_antes, v_sync_depois));
  -- 21.9 color_swatches refeito (swatch traz o estoque novo)
  SELECT color_swatches INTO v_sw FROM public.products WHERE id = v_prod;
  PERFORM pg_temp.rpt('21.9 color_swatches refeito para o produto alterado', v_sw IS NOT NULL AND jsonb_array_length(v_sw) = 1 AND (v_sw->0->>'stock_quantity')::int = 843281, 'esperado stock_quantity 843281 (843241+40+0); swatches=' || left(COALESCE(v_sw::text, 'null'), 160));
  -- 21.10 sem trava falsa de edição manual
  SELECT locked_fields INTO v_locked FROM public.products WHERE id = v_prod;
  PERFORM pg_temp.rpt('21.10 sync não cria trava em locked_fields', NOT ('stock_quantity' = ANY(COALESCE(v_locked, '{}'))), 'locked_fields=' || COALESCE(v_locked::text, 'null'));
  -- 21.11 2ª execução: 0/0/0 (e nada fechado/refeito)
  v_r2 := public.fn_xbz_stock_fast_sync_v3(v_xbz);
  PERFORM pg_temp.rpt('21.11 2ª execução = 0/0/0',
    (v_r2->>'silver_updated')::int = 0 AND (v_r2->>'vss_updated')::int = 0 AND (v_r2->>'variants_updated')::int = 0
      AND (v_r2->>'bronze_closed')::int = 0 AND (v_r2->>'swatches_rebuilt')::int = 0, 'retorno=' || v_r2::text);
  -- 21.12 padronizar de novo depois do sync NÃO devolve o valor velho (o ping-pong do trap 3)
  PERFORM public.fn_standardize_variant(v_ra);
  SELECT stock_quantity INTO v_ppv FROM public.produtos_padronizacao_variantes WHERE raw_id = v_ra;
  PERFORM public.fn_xbz_stock_fast_sync_v3(v_xbz);
  SELECT stock_quantity INTO v_pv FROM public.product_variants WHERE id = v_va;
  PERFORM pg_temp.rpt('21.12 padronizar depois do sync mantém o estoque do Bronze', v_ppv = 843241 AND v_pv = 843241, format('prata=%s ouro=%s esperado 843241', v_ppv, v_pv));
  -- 21.13 ACL da função interna: sem anon/authenticated
  PERFORM pg_temp.rpt('21.13 v3 só para service_role/postgres',
    NOT has_function_privilege('anon', 'public.fn_xbz_stock_fast_sync_v3(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.fn_xbz_stock_fast_sync_v3(uuid)', 'EXECUTE')
    AND has_function_privilege('service_role', 'public.fn_xbz_stock_fast_sync_v3(uuid)', 'EXECUTE'), '');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('XBZ', '21 erro inesperado', 'FAIL', SQLERRM);
END
$teste$;

\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res ORDER BY n;
ROLLBACK;
