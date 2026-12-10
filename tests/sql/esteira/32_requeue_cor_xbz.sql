-- Cenário 32 (Bloco 0.3): requeue dos raws travados por chk_padvar_color_id_requer_nome, com backup do estado anterior.
-- Reexecuta o passo de requeue da migration 20261220110000 (via \ir, idempotente) dentro de BEGIN ... ROLLBACK.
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
