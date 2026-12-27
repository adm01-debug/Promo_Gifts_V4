-- Cenário 34 (Bloco 1.3 do plano Medallion): diameter_cm/circumference_cm travam em edição humana; circumference_cm segue
-- para product_physical pelo mesmo caminho do gatilho trg_sync_product_physical (sem apagar valor existente); a Prata passa a
-- gravar pvc_free, is_seasonal e diameter_cm; a promoção marca sync_status='synced' + last_sync_at e respeita a trava.
-- Roda em BEGIN ... ROLLBACK, fixture própria (fornecedor/produto ZZESTEIRA34), sem depender de _lib.sql nem de dados.
-- Uso: psql -X -q -f 34_medallion_1_3_fisico_travas_colunas_omitidas.sql   Saída: linhas "PASS|FAIL|SKIP|fornecedor|cenário|detalhe".
\set ON_ERROR_STOP off
BEGIN;
SET LOCAL client_min_messages = warning;

CREATE TEMP TABLE _res (n serial, fornecedor text, cenario text, status text, detalhe text);
CREATE FUNCTION pg_temp.rpt(p_forn text, p_cen text, p_ok boolean, p_det text DEFAULT '') RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES (p_forn, p_cen, CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, COALESCE(p_det, ''));
$$;

DO $teste$
DECLARE
  v_sup  constant uuid := '5e000000-0000-0000-0000-000000000034';
  v_org  constant uuid := '0e000000-0000-0000-0000-0000000000a4';
  v_cat0 constant uuid := 'c0000000-0000-0000-0000-000000000000';
  v_usr  constant uuid := '0e000000-0000-0000-0000-0000000000b4';
  v_r1 uuid := '3e000000-0000-0000-0000-000000000341';
  v_r2 uuid := '3e000000-0000-0000-0000-000000000342';
  v_r3 uuid := '3e000000-0000-0000-0000-000000000343';
  v_pid uuid; v_pad uuid; v_pad2 uuid; v_res jsonb; v_lock text[]; v_n int;
  v_pp public.produtos_padronizacao%ROWTYPE; v_pp_h1 text; v_pp_h2 text;
  v_ph public.product_physical%ROWTYPE; v_pr public.products%ROWTYPE; v_err text;
BEGIN
  INSERT INTO public.organizations(id, name, slug) VALUES (v_org, 'org teste 34', 'org-teste-34');
  INSERT INTO public.suppliers(id, name, code, organization_id) VALUES (v_sup, 'FORN TESTE 34', 'ZZ34', v_org);
  INSERT INTO public.categories(id, name, slug, organization_id) VALUES (v_cat0, 'Outros teste 34', 'outros-teste-34', v_org) ON CONFLICT DO NOTHING;

  -- ═══ A) Prata: pvc_free, is_seasonal, diameter_cm (chaves do raw SPOT) ═══
  PERFORM set_config('app.write_source', 'pipeline', true);
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, content_hash)
  VALUES (v_r1, v_sup, 'ZZ34-A', 'ZZ34-A',
          '{"nome":"Caneca teste 34","CombinedSizes":"ø95 x 110 mm","PvcFree":"true","IsSeasonal":"false"}', 'h1');
  BEGIN v_res := public.fn_standardize_raw(v_r1); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; END;
  SELECT * INTO v_pp FROM public.produtos_padronizacao WHERE supplier_id = v_sup AND supplier_reference = 'ZZ34-A';
  v_pad := v_pp.id;
  PERFORM pg_temp.rpt('SPOT', '34.1 Prata grava pvc_free=true (raw PvcFree)', v_pp.pvc_free IS TRUE, format('pvc_free=%s err=%s', v_pp.pvc_free, v_err));
  PERFORM pg_temp.rpt('SPOT', '34.2 Prata grava is_seasonal=false (raw IsSeasonal)', v_pp.is_seasonal IS FALSE, format('is_seasonal=%s', v_pp.is_seasonal));
  PERFORM pg_temp.rpt('SPOT', '34.3 Prata grava diameter_cm=9.5 (CombinedSizes ø95 mm)', v_pp.diameter_cm = 9.5, format('diameter_cm=%s', v_pp.diameter_cm));

  -- 34.4 segunda execução: nenhum campo de negócio muda
  v_pp_h1 := md5((to_jsonb(v_pp) - 'updated_at' - 'standardized_at' - 'created_at')::text);
  PERFORM public.fn_standardize_raw(v_r1);
  SELECT * INTO v_pp FROM public.produtos_padronizacao WHERE id = v_pad;
  v_pp_h2 := md5((to_jsonb(v_pp) - 'updated_at' - 'standardized_at' - 'created_at')::text);
  PERFORM pg_temp.rpt('SPOT', '34.4 2a execução do padronizador = 0 mudanças na Prata', v_pp_h1 = v_pp_h2, format('%s / %s', v_pp_h1, v_pp_h2));

  -- 34.5 raw sem chaves: não apaga o valor já gravado (COALESCE) e não inventa diâmetro de medida retangular
  UPDATE public.supplier_products_raw SET raw_data = '{"nome":"Caneca teste 34","CombinedSizes":"10 x 5 x 3 cm"}', content_hash = 'h2' WHERE id = v_r1;
  PERFORM public.fn_standardize_raw(v_r1);
  SELECT * INTO v_pp FROM public.produtos_padronizacao WHERE id = v_pad;
  PERFORM pg_temp.rpt('SPOT', '34.5 raw sem PvcFree/IsSeasonal/ø não apaga o que já estava', v_pp.pvc_free IS TRUE AND v_pp.is_seasonal IS FALSE AND v_pp.diameter_cm = 9.5,
                      format('pvc=%s sazonal=%s diam=%s', v_pp.pvc_free, v_pp.is_seasonal, v_pp.diameter_cm));
  -- produto retangular novo: diâmetro fica nulo
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, content_hash)
  VALUES (v_r2, v_sup, 'ZZ34-B', 'ZZ34-B', '{"nome":"Caixa teste 34","CombinedSizes":"10 x 5 x 3 cm"}', 'h3');
  PERFORM public.fn_standardize_raw(v_r2);
  SELECT * INTO v_pp FROM public.produtos_padronizacao WHERE supplier_id = v_sup AND supplier_reference = 'ZZ34-B';
  PERFORM pg_temp.rpt('SPOT', '34.6 medida retangular não vira diâmetro', v_pp.diameter_cm IS NULL AND v_pp.pvc_free IS NULL AND v_pp.is_seasonal IS NULL,
                      format('diam=%s pvc=%s sazonal=%s', v_pp.diameter_cm, v_pp.pvc_free, v_pp.is_seasonal));

  -- ═══ B) Promoção: sync_status/last_sync_at, diâmetro até o Ouro e product_physical ═══
  UPDATE public.supplier_products_raw SET raw_data = '{"nome":"Caneca teste 34","CombinedSizes":"ø95 x 110 mm","PvcFree":"true","IsSeasonal":"false"}', content_hash = 'h4' WHERE id = v_r1;
  PERFORM public.fn_standardize_raw(v_r1);
  UPDATE public.produtos_padronizacao SET circumference_cm = 29.8 WHERE id = v_pad;
  BEGIN v_res := public.fn_promote_padronizacao(v_pad); v_err := NULL;
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM; v_res := NULL; END;
  v_pid := (v_res->>'product_id')::uuid;
  PERFORM pg_temp.rpt('SPOT', '34.7 promoção roda', COALESCE((v_res->>'success')::boolean, false), COALESCE(v_err, v_res::text));
  SELECT * INTO v_pr FROM public.products WHERE id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.8 produto promovido: sync_status=synced e last_sync_at preenchido', v_pr.sync_status = 'synced' AND v_pr.last_sync_at IS NOT NULL,
                      format('sync_status=%s last_sync_at=%s', v_pr.sync_status, v_pr.last_sync_at));
  PERFORM pg_temp.rpt('SPOT', '34.9 diameter_cm chega ao Ouro', v_pr.diameter_cm = 9.5, format('diameter_cm=%s', v_pr.diameter_cm));
  SELECT * INTO v_ph FROM public.product_physical WHERE product_id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.10 product_physical recebe diâmetro e circunferência', v_ph.diameter_cm = 9.5 AND v_ph.circumference_cm = 29.8,
                      format('diam=%s circ=%s', v_ph.diameter_cm, v_ph.circumference_cm));
  SELECT locked_fields INTO v_lock FROM public.products WHERE id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.11 promoção (origem pipeline) não cria trava', COALESCE(cardinality(v_lock), 0) = 0, format('locked_fields=%s', v_lock));
  v_res := public.fn_promote_padronizacao(v_pad);
  PERFORM pg_temp.rpt('SPOT', '34.12 2a promoção da mesma Prata = recusada, 0 mudanças', (v_res->>'success')::boolean IS FALSE AND v_res->>'error' = 'status_invalido', v_res::text);

  -- ═══ C) trava por edição humana (pessoa logada) ═══
  PERFORM set_config('app.write_source', '', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_usr, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_usr::text, true);   -- auth.uid() de versões antigas do auth lê esta chave
  UPDATE public.products SET diameter_cm = 11.25 WHERE id = v_pid;
  SELECT locked_fields INTO v_lock FROM public.products WHERE id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.13 edição manual de diameter_cm trava o campo', v_lock @> ARRAY['diameter_cm'], format('locked_fields=%s', v_lock));
  UPDATE public.products SET circumference_cm = 31 WHERE id = v_pid;
  SELECT locked_fields INTO v_lock FROM public.products WHERE id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.14 edição manual de circumference_cm trava o campo', v_lock @> ARRAY['circumference_cm'], format('locked_fields=%s', v_lock));
  SELECT count(*) INTO v_n FROM public.product_edit_audit WHERE product_id = v_pid AND campo IN ('diameter_cm','circumference_cm') AND criou_trava;
  PERFORM pg_temp.rpt('SPOT', '34.15 trilha product_edit_audit registra as duas travas', v_n = 2, format('linhas=%s', v_n));
  SELECT * INTO v_ph FROM public.product_physical WHERE product_id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.16 gatilho sincroniza a edição para product_physical', v_ph.diameter_cm = 11.25 AND v_ph.circumference_cm = 31, format('diam=%s circ=%s', v_ph.diameter_cm, v_ph.circumference_cm));

  -- 34.17 apagar circumference_cm em products NÃO apaga o valor em product_physical (COALESCE novo/antigo)
  UPDATE public.products SET circumference_cm = NULL WHERE id = v_pid;
  SELECT * INTO v_ph FROM public.product_physical WHERE product_id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.17 circumference_cm nulo em products não zera product_physical', v_ph.circumference_cm = 31, format('circ=%s', v_ph.circumference_cm));

  -- 34.18 nova promoção do fornecedor NÃO sobrescreve o diâmetro travado
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  UPDATE public.produtos_padronizacao SET status = 'standardized', diameter_cm = 7.77 WHERE id = v_pad;
  v_res := public.fn_promote_padronizacao(v_pad);
  SELECT * INTO v_pr FROM public.products WHERE id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.18 promoção respeita diameter_cm travado', v_pr.diameter_cm = 11.25, format('diam=%s (Prata 7.77)', v_pr.diameter_cm));

  -- 34.19 sem pessoa logada e sem origem conhecida: não cria trava nova (regra da 20261209160000)
  UPDATE public.products SET width_cm = 3.3 WHERE id = v_pid;
  SELECT locked_fields INTO v_lock FROM public.products WHERE id = v_pid;
  PERFORM pg_temp.rpt('SPOT', '34.19 escrita sem pessoa não trava (comportamento preservado)', NOT (v_lock @> ARRAY['width_cm']), format('locked_fields=%s', v_lock));
END
$teste$;

SELECT status || '|' || fornecedor || '|' || cenario || '|' || detalhe FROM _res ORDER BY n;
ROLLBACK;
