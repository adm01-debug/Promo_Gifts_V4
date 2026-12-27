-- Cenário 32 (Bloco 0.3): requeue dos raws travados por chk_padvar_color_id_requer_nome, com backup do estado anterior.
-- Reexecuta o passo de requeue + repadronização da migration 20261220110000 (via \ir, idempotente) dentro de BEGIN ... ROLLBACK.
-- Inclui o cenário de produção: raw quarantined + product_id + content_hash igual (o gatilho promoveria a processed sem reprocessar).
-- IMPORTANTE: rode com `psql -f` a partir deste arquivo (o \ir resolve o caminho relativo a ele); não use stdin.
\set ON_ERROR_STOP off
BEGIN;
SET LOCAL client_min_messages = warning;

CREATE TEMP TABLE _res (n serial, fornecedor text, cenario text, status text, detalhe text);
CREATE FUNCTION pg_temp.rpt(p_cen text, p_ok boolean, p_det text DEFAULT '') RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('XBZ', p_cen, CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, COALESCE(p_det, ''));
$$;

DO $prep$
DECLARE
  v_xbz constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_erro jsonb := '{"stage":"standardize","erro":"new row for relation \"produtos_padronizacao_variantes\" violates check constraint \"chk_padvar_color_id_requer_nome\""}';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = v_xbz) THEN
    INSERT INTO public.suppliers(id, name, code) VALUES (v_xbz, 'XBZ', 'XBZ');
  END IF;
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, content_hash, status, attempts, process_errors, last_error)
  VALUES ('3e000000-0000-0000-0000-000000000a01', v_xbz, 'ZZ32-A', 'ZZ32-A', '{"CodigoComposto":"ZZ32-A-CRU"}', 'h', 'failed', 2, v_erro, v_erro),
         ('3e000000-0000-0000-0000-000000000a02', v_xbz, 'ZZ32-B', 'ZZ32-B', '{"CodigoComposto":"ZZ32-B-FOS"}', 'h', 'quarantined', 5, v_erro, v_erro),
         ('3e000000-0000-0000-0000-000000000a03', v_xbz, 'ZZ32-C', 'ZZ32-C', '{"CodigoComposto":"ZZ32-C"}', 'h', 'failed', 1, '{"stage":"standardize","erro":"outro erro qualquer"}', '{"erro":"outro"}'),
         ('3e000000-0000-0000-0000-000000000a04', v_xbz, 'ZZ32-D', 'ZZ32-D', '{"CodigoComposto":"ZZ32-D"}', 'h', 'pending', 0, NULL, NULL);
END
$prep$;


-- cenário de produção: 4 raws reais (CorWebPrincipal='', Id=0, só CorWebSecundaria) quarantined + product_id, com a Prata já
-- gravada com outra cor; + 1 raw cuja repadronização falha de propósito (gatilho de teste) para provar que o erro não aborta.
DO $prep2$
DECLARE
  v_xbz constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_org uuid; v_grp uuid := '0e000000-0000-0000-0000-0000000000d2'; v_prod uuid := '1e000000-0000-0000-0000-000000000032';
  v_cat uuid; v_cor_velha uuid := '0e000000-0000-0000-0000-0000000000e0';
  v_erro text := 'new row for relation "produtos_padronizacao_variantes" violates check constraint "chk_padvar_color_id_requer_nome"';
  r record; v_n int := 0;
BEGIN
  SELECT id INTO v_org FROM public.organizations ORDER BY created_at NULLS LAST LIMIT 1;
  IF v_org IS NULL THEN
    v_org := '0e000000-0000-0000-0000-0000000000a1';
    INSERT INTO public.organizations(id, name, slug) VALUES (v_org, 'org teste 32', 'org-teste-32');
  END IF;
  SELECT id INTO v_cat FROM public.categories LIMIT 1;
  IF v_cat IS NULL THEN
    v_cat := '0e000000-0000-0000-0000-0000000000c2';
    INSERT INTO public.categories(id, name, slug, organization_id) VALUES (v_cat, 'cat teste 32', 'cat-teste-32', v_org);
  END IF;
  INSERT INTO public.color_groups(id, organization_id, name, slug) VALUES (v_grp, v_org, 'grupo teste 32', 'grupo-teste-32');
  INSERT INTO public.color_variations(id, organization_id, group_id, name, slug, hex_code, color_group_id) VALUES
    (v_cor_velha, v_org, v_grp, 'COR VELHA ZZ32', 'cor-velha-zz32', '#010101', v_grp),
    ('0e000000-0000-0000-0000-0000000000f1', v_org, v_grp, 'BEGE', 'bege-zz32', '#E8D8B0', v_grp),
    ('0e000000-0000-0000-0000-0000000000f2', v_org, v_grp, 'AZUL', 'azul-zz32', '#0033AA', v_grp),
    ('0e000000-0000-0000-0000-0000000000f3', v_org, v_grp, 'PRATA', 'prata-zz32', '#C0C0C0', v_grp),
    ('0e000000-0000-0000-0000-0000000000f4', v_org, v_grp, 'PRETO', 'preto-zz32', '#000000', v_grp);
  INSERT INTO public.products(id, organization_id, name, sku, sku_promo, category_id, supplier_id, supplier_reference, is_active)
  VALUES (v_prod, v_org, 'ZZESTEIRA32', 'ZZESTEIRA32', 'ZZESTEIRA32', v_cat, v_xbz, 'ZZ32', true);
  PERFORM set_config('app.write_source', 'pipeline', true);

  FOR r IN SELECT * FROM (VALUES
      ('3e000000-0000-0000-0000-000000000b01'::uuid, 'ZZ32-14844-CRU',          '14844-CRU',          'BEGE'),
      ('3e000000-0000-0000-0000-000000000b02'::uuid, 'ZZ32-P@14979-CRU/AZM',    'P@14979-CRU/AZM',    'AZUL'),
      ('3e000000-0000-0000-0000-000000000b03'::uuid, 'ZZ32-12191-CAIXINHA-BRI', '12191-CAIXINHA-BRI', 'PRATA'),
      ('3e000000-0000-0000-0000-000000000b04'::uuid, 'ZZ32-P@14979-CRU/PRE',    'P@14979-CRU/PRE',    'PRETO'),
      ('3e000000-0000-0000-0000-000000000b05'::uuid, 'ZZ32-ERRO',         'ZZ32-ERRO',          'PRETO')
    ) AS t(id, ref, cc, sec)
  LOOP
    -- 1) carga boa: Prata grava COR VELHA ZZ32 com color_id
    INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, stock_data, content_hash)
    VALUES (r.id, v_xbz, r.ref, r.ref,
            jsonb_build_object('CodigoComposto', r.cc, 'CorWebPrincipal', 'COR VELHA ZZ32', 'CorWebPrincipalId', '999732', 'PrecoVenda', 5), '{"Quantity":4}', 'h');
    PERFORM public.fn_standardize_variant(r.id);
    -- 2) o raw passa a ter o dado defeituoso da API e trava por quarentena (attempts 4 + erro => 5 => quarantined), com product_id
    UPDATE public.supplier_products_raw
       SET raw_data = jsonb_build_object('CodigoComposto', r.cc, 'CorWebPrincipal', '', 'CorWebPrincipalId', 0,
                                         'CorWebSecundaria', r.sec, 'CorPredominante', NULL, 'PrecoVenda', 5),
           product_id = v_prod, attempts = 4, process_errors = jsonb_build_object('stage','standardize','erro', v_erro)
     WHERE id = r.id;
    v_n := v_n + 1;
  END LOOP;
  -- falha de propósito na repadronização do raw b05
  CREATE FUNCTION pg_temp.falha_zz32() RETURNS trigger LANGUAGE plpgsql AS $f$
  BEGIN IF NEW.variant_reference = 'ZZ32-ERRO' THEN RAISE EXCEPTION 'erro forcado zz32'; END IF; RETURN NEW; END $f$;
  CREATE TRIGGER trg_falha_zz32 BEFORE INSERT OR UPDATE ON public.produtos_padronizacao_variantes
    FOR EACH ROW EXECUTE FUNCTION pg_temp.falha_zz32();
END
$prep2$;

\ir ../../../supabase/migrations/20261220110000_medallion_0_3_cores_xbz_fallback_e_requeue.sql

DO $chk$
DECLARE
  v_a text; v_b text; v_c text; v_d text; v_att_a int; v_pe_a jsonb; v_bk int; v_bk_old record; v_bk_total int;
BEGIN
  SELECT status::text, attempts, process_errors INTO v_a, v_att_a, v_pe_a FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000a01';
  SELECT status::text INTO v_b FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000a02';
  SELECT status::text INTO v_c FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000a03';
  SELECT status::text INTO v_d FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000a04';
  PERFORM pg_temp.rpt('32.1 failed por chk_padvar_color_id_requer_nome volta a pending zerado', v_a = 'pending' AND v_att_a = 0 AND v_pe_a IS NULL, format('status=%s attempts=%s process_errors=%s', v_a, v_att_a, v_pe_a));
  PERFORM pg_temp.rpt('32.2 quarantined pelo mesmo erro volta a pending', v_b = 'pending', 'status=' || v_b);
  PERFORM pg_temp.rpt('32.3 failed por OUTRO erro não é tocado', v_c = 'failed', 'status=' || v_c);
  PERFORM pg_temp.rpt('32.4 pending continua pending', v_d = 'pending', 'status=' || v_d);
  SELECT count(*) INTO v_bk FROM public._bkp_spr_cor_requeue_20261220 WHERE id IN ('3e000000-0000-0000-0000-000000000a01', '3e000000-0000-0000-0000-000000000a02');
  SELECT count(*) INTO v_bk_total FROM public._bkp_spr_cor_requeue_20261220 WHERE id IN ('3e000000-0000-0000-0000-000000000a03', '3e000000-0000-0000-0000-000000000a04');
  SELECT status::text AS st, attempts AS att, process_errors IS NOT NULL AS tem_erro INTO v_bk_old FROM public._bkp_spr_cor_requeue_20261220 WHERE id = '3e000000-0000-0000-0000-000000000a02';
  PERFORM pg_temp.rpt('32.5 estado anterior guardado só dos requeue (status, attempts, process_errors)', v_bk = 2 AND v_bk_total = 0 AND v_bk_old.st = 'quarantined' AND v_bk_old.att = 5 AND v_bk_old.tem_erro,
    format('salvos=%s indevidos=%s anterior(b)=%s/%s/%s', v_bk, v_bk_total, v_bk_old.st, v_bk_old.att, v_bk_old.tem_erro));
END
$chk$;

DO $chk3$
DECLARE
  v_xbz constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_ok int; v_snap int; v_err_status text; v_err_pe text; v_st1 text; v_det text;
BEGIN
  SELECT count(*) INTO v_ok FROM public.produtos_padronizacao_variantes pv
   WHERE pv.supplier_id = v_xbz
     AND pv.variant_reference IN ('ZZ32-14844-CRU','ZZ32-P@14979-CRU/AZM','ZZ32-12191-CAIXINHA-BRI','ZZ32-P@14979-CRU/PRE')
     -- cor nova preenchida no lugar da velha; o nome final segue o de-para de supplier_colors (ex.: BEGE -> BEGE NUDE)
     AND NULLIF(btrim(pv.color_name), '') IS NOT NULL AND pv.color_name <> 'COR VELHA ZZ32'
     AND pv.color_id IS NOT NULL;
  SELECT string_agg(variant_reference || '=' || COALESCE(color_name, 'NULL'), ', ' ORDER BY variant_reference) INTO v_det
    FROM public.produtos_padronizacao_variantes WHERE supplier_id = v_xbz AND variant_reference IN ('ZZ32-14844-CRU','ZZ32-P@14979-CRU/AZM','ZZ32-12191-CAIXINHA-BRI','ZZ32-P@14979-CRU/PRE');
  PERFORM pg_temp.rpt('32.7 raw quarantined + product_id: Prata fica com a cor nova (color_name e color_id preenchidos)', v_ok = 4, format('%s de 4 ok; %s', v_ok, v_det));
  SELECT status::text INTO v_st1 FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000b01';
  PERFORM pg_temp.rpt('32.8 raws com product_id saem da quarentena (processed pelo gatilho, Prata já refeita)', v_st1 = 'processed', 'status=' || v_st1);
  SELECT count(*) INTO v_snap FROM public._bkp_ppv_cor_requeue_20261220 WHERE raw_id::text LIKE '3e000000-0000-0000-0000-000000000b0%' AND snapshot->>'color_name' = 'COR VELHA ZZ32';
  PERFORM pg_temp.rpt('32.9 estado anterior da Prata guardado (cor velha)', v_snap >= 4, 'snapshots com cor velha=' || v_snap);
  SELECT status::text, process_errors::text INTO v_err_status, v_err_pe FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000b05';
  PERFORM pg_temp.rpt('32.10 erro de um raw é gravado no process_errors dele e não aborta os demais', v_err_pe LIKE '%erro forcado zz32%' AND v_ok = 4, format('status=%s process_errors=%s', v_err_status, left(v_err_pe, 120)));
END
$chk3$;

-- 2ª aplicação do requeue: nada novo (idempotente) e o backup não é sobrescrito
\ir ../../../supabase/migrations/20261220110000_medallion_0_3_cores_xbz_fallback_e_requeue.sql
DO $chk2$ BEGIN PERFORM pg_temp.rpt('32.6 reaplicar é idempotente (backup intacto)',
  (SELECT count(*) FROM public._bkp_spr_cor_requeue_20261220 WHERE id IN ('3e000000-0000-0000-0000-000000000a01', '3e000000-0000-0000-0000-000000000a02')) = 2
  AND (SELECT attempts FROM public._bkp_spr_cor_requeue_20261220 WHERE id = '3e000000-0000-0000-0000-000000000a02') = 5, ''); END $chk2$;

\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res ORDER BY n;
ROLLBACK;
