-- Cenário 33 (Bloco 0.3, decisão do dono 10/12): supplier_colors XBZ 'CREME' passa de Branco Off White para Natural, e o
-- raw CREME (quarantined + product_id) termina com color_id de Natural. Roda em BEGIN ... ROLLBACK.
-- Reexecuta a migration 20261220110000 via \ir: rode com `psql -f` de dentro desta pasta (não use stdin).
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
  v_off constant uuid := '125eeab7-0a7c-49e6-b9e5-73cacc34e330'; v_nat constant uuid := '0ee9d87f-9a1f-4d8f-b54a-a66ea06bab86';
  v_org uuid; v_grp uuid := '0e000000-0000-0000-0000-0000000000d6'; v_cat uuid; v_prod uuid := '1e000000-0000-0000-0000-000000000033';
  v_erro text := 'new row for relation "produtos_padronizacao_variantes" violates check constraint "chk_padvar_color_id_requer_nome"';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = v_xbz) THEN INSERT INTO public.suppliers(id, name, code) VALUES (v_xbz, 'XBZ', 'XBZ'); END IF;
  SELECT id INTO v_org FROM public.organizations ORDER BY created_at NULLS LAST LIMIT 1;
  IF v_org IS NULL THEN v_org := '0e000000-0000-0000-0000-0000000000a1'; INSERT INTO public.organizations(id, name, slug) VALUES (v_org, 'org teste 33', 'org-teste-33'); END IF;
  SELECT id INTO v_cat FROM public.categories LIMIT 1;
  IF v_cat IS NULL THEN v_cat := '0e000000-0000-0000-0000-0000000000c3'; INSERT INTO public.categories(id, name, slug, organization_id) VALUES (v_cat, 'cat teste 33', 'cat-teste-33', v_org); END IF;
  INSERT INTO public.color_groups(id, organization_id, name, slug) VALUES (v_grp, v_org, 'grupo teste 33', 'grupo-teste-33');
  INSERT INTO public.color_variations(id, organization_id, group_id, name, slug, hex_code, color_group_id) VALUES
    (v_off, v_org, v_grp, 'Branco Off White', 'branco-off-white-z33', '#F5F5EF', v_grp),
    (v_nat, v_org, v_grp, 'Natural', 'natural-z33', '#E3D9C6', v_grp),
    ('0e000000-0000-0000-0000-0000000000e6', v_org, v_grp, 'COR VELHA Z33', 'cor-velha-z33', '#010101', v_grp)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.supplier_colors(organization_id, supplier_id, name, code, color_variation_id, source, is_active) VALUES
    (v_org, v_xbz, 'CREME', 'CRE', v_off, 'api_ruiz', true),
    (v_org, v_xbz, 'OUTRA Z33', 'OZ3', v_off, 'api_ruiz', true)   -- não é CREME: não pode ser tocada
  ON CONFLICT (organization_id, supplier_id, name) DO UPDATE SET color_variation_id = EXCLUDED.color_variation_id, is_active = true;
  INSERT INTO public.products(id, organization_id, name, sku, sku_promo, category_id, supplier_id, supplier_reference, is_active)
  VALUES (v_prod, v_org, 'ZZESTEIRA33', 'ZZESTEIRA33', 'ZZESTEIRA33', v_cat, v_xbz, 'ZZ33', true);
  PERFORM set_config('app.write_source', 'pipeline', true);
  -- raw CREME: Prata com cor velha, depois dado defeituoso + quarantined + product_id (como em produção)
  INSERT INTO public.supplier_products_raw(id, supplier_id, supplier_reference, supplier_sku, raw_data, stock_data, content_hash)
  VALUES ('3e000000-0000-0000-0000-000000000c01', v_xbz, 'ZZ33-CREME', 'ZZ33-CREME',
          '{"CodigoComposto":"ZZ33-CREME","CorWebPrincipal":"COR VELHA Z33","CorWebPrincipalId":"9","PrecoVenda":5}', '{"Quantity":4}', 'h');
  PERFORM public.fn_standardize_variant('3e000000-0000-0000-0000-000000000c01');
  UPDATE public.supplier_products_raw
     SET raw_data = '{"CodigoComposto":"ZZ33-CREME","CorWebPrincipal":"","CorWebPrincipalId":0,"CorWebSecundaria":"CREME","CorPredominante":null,"PrecoVenda":5}',
         product_id = v_prod, attempts = 4, process_errors = jsonb_build_object('stage','standardize','erro', v_erro)
   WHERE id = '3e000000-0000-0000-0000-000000000c01';
END
$prep$;

\ir ../../../supabase/migrations/20261220110000_medallion_0_3_cores_xbz_fallback_e_requeue.sql

DO $chk$
DECLARE
  v_nat constant uuid := '0ee9d87f-9a1f-4d8f-b54a-a66ea06bab86'; v_off constant uuid := '125eeab7-0a7c-49e6-b9e5-73cacc34e330';
  v_cv_creme uuid; v_cv_outra uuid; v_bk int; v_cid uuid; v_nome text; v_st text;
BEGIN
  SELECT color_variation_id INTO v_cv_creme FROM public.supplier_colors WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND name = 'CREME';
  SELECT color_variation_id INTO v_cv_outra FROM public.supplier_colors WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND name = 'OUTRA Z33';
  PERFORM pg_temp.rpt('33.1 supplier_colors CREME aponta para Natural; outra cor não é tocada', v_cv_creme = v_nat AND v_cv_outra = v_off, format('creme=%s outra=%s', v_cv_creme, v_cv_outra));
  SELECT count(*) INTO v_bk FROM public._bkp_supplier_colors_cor_20261220 WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND name = 'CREME' AND color_variation_id = v_off;
  PERFORM pg_temp.rpt('33.2 estado anterior (Branco Off White) guardado no backup', v_bk = 1, 'backup=' || v_bk);
  SELECT color_id, color_name INTO v_cid, v_nome FROM public.produtos_padronizacao_variantes WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND variant_reference = 'ZZ33-CREME';
  SELECT status::text INTO v_st FROM public.supplier_products_raw WHERE id = '3e000000-0000-0000-0000-000000000c01';
  PERFORM pg_temp.rpt('33.3 raw CREME (quarantined + product_id) termina com color_id de Natural', v_cid = v_nat AND v_nome = 'NATURAL' AND v_st = 'processed', format('color_id=%s nome=%s raw=%s', v_cid, v_nome, v_st));
END
$chk$;

-- reaplicar: guarda por valor antigo, nada é trocado de novo
\ir ../../../supabase/migrations/20261220110000_medallion_0_3_cores_xbz_fallback_e_requeue.sql
DO $chk2$ BEGIN
  PERFORM pg_temp.rpt('33.4 reaplicar é idempotente (CREME segue em Natural, backup com 1 linha)',
    (SELECT color_variation_id FROM public.supplier_colors WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND name = 'CREME') = '0ee9d87f-9a1f-4d8f-b54a-a66ea06bab86'
    AND (SELECT count(*) FROM public._bkp_supplier_colors_cor_20261220 WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND name = 'CREME') = 1, '');
END $chk2$;

-- rollback: devolve o de-para
\ir ../../../supabase/rollbacks/20261220110000_rollback.sql
DO $chk3$ BEGIN
  PERFORM pg_temp.rpt('33.5 rollback devolve CREME a Branco Off White',
    (SELECT color_variation_id FROM public.supplier_colors WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND name = 'CREME') = '125eeab7-0a7c-49e6-b9e5-73cacc34e330', '');
END $chk3$;

\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res ORDER BY n;
ROLLBACK;
