-- Migration: 20261225190000_xbz_caixa_master_e_quantidade_da_proxima_chegada
-- Rollback: supabase/rollbacks/20261225190000_rollback.sql
--
-- O fluxo diario da XBZ passou a gravar no Bronze (raw_data), a partir da segunda API do fornecedor:
--   CaixaMasterQtd / PesoKg / ComprimentoCm / LarguraCm / AlturaCm  e  ProximaChegadaData / ProximaChegadaQtd.
--
-- 1. De-para Bronze -> Prata da caixa master. Hoje box_quantity esta vazio nos 4.479 produtos XBZ ativos.
--    fn_standardize_raw ja le supplier_field_mappings e preserva o valor anterior quando o campo nao vem.
-- 2. fn_standardize_variant, ramo XBZ: a quantidade da proxima chegada era "estoque total - estoque principal",
--    que e mercadoria em outro deposito, nao a caminho. Medido em 15/12/2026 contra os containers do fornecedor:
--    4 de 1.633 itens iguais, 1.471 com erro acima de 20%. Passa a usar o numero informado; sem ele, fica NULL.
--
-- Nao muda assinatura, grants, cron nem estoque disponivel. Nao desativa produto.

INSERT INTO public.supplier_field_mappings
  (supplier_id, source_field, source_path, target_table, target_field, transform_type, is_active, priority)
SELECT s.id, v.origem, v.origem, 'products', v.destino, 'direct', true, v.prioridade
  FROM public.suppliers s
 CROSS JOIN (VALUES
   ('CaixaMasterQtd',           'box_quantity',  70),
   ('CaixaMasterPesoKg',        'box_weight_kg', 71),
   ('CaixaMasterComprimentoCm', 'box_length_cm', 72),
   ('CaixaMasterLarguraCm',     'box_width_cm',  73),
   ('CaixaMasterAlturaCm',      'box_height_cm', 74)
 ) AS v(origem, destino, prioridade)
 WHERE s.id = 'd6718a29-e954-4c1b-bd84-03ea24884900'
ON CONFLICT (supplier_id, source_field, target_table, target_field) DO UPDATE SET is_active = true, updated_at = now();

DO $mig$
DECLARE
  v_oid constant regprocedure := 'public.fn_standardize_variant(uuid)'::regprocedure;
  v_def text;
  v_md5 text;
  v_ini int;
  v_fim int;
  v_novo constant text := $n$    -- Proxima chegada informada pelo fornecedor (containers). Sem ela, vale a data do catalogo e quantidade NULL.
    v_nd1:=CASE WHEN r.raw_data->>'ProximaChegadaData' ~ '^\d{4}-\d{2}-\d{2}' THEN LEFT(r.raw_data->>'ProximaChegadaData',10)::date
                WHEN r.raw_data->>'ReposicaoDataPrevista' IS NOT NULL AND LEFT(r.raw_data->>'ReposicaoDataPrevista',4)!='0001' THEN LEFT(r.raw_data->>'ReposicaoDataPrevista',10)::date ELSE NULL END;
    v_nq1:=NULLIF(GREATEST(public.fn_safe_int(r.raw_data->>'ProximaChegadaQtd'),0),0);
$n$;
BEGIN
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '6e3326e203d3b45bcc74865442263bb9' THEN
    RAISE EXCEPTION 'deriva: fn_standardize_variant(uuid) vivo tem md5(prosrc) % (esperado 6e3326e203d3b45bcc74865442263bb9)', v_md5;
  END IF;
  v_def := pg_get_functiondef(v_oid);
  v_ini := position($a$    v_nd1:=CASE WHEN r.raw_data->>'ReposicaoDataPrevista' IS NOT NULL$a$ IN v_def);
  v_fim := position(E'\n\n  ELSIF r.supplier_id = v_ASIA THEN' IN v_def);
  IF v_ini = 0 OR v_fim <= v_ini OR position('QuantidadeDisponivelEstoquePrincipal' IN substr(v_def, v_ini, v_fim - v_ini)) = 0 THEN
    RAISE EXCEPTION 'trecho da proxima chegada XBZ nao encontrado';
  END IF;
  EXECUTE left(v_def, v_ini - 1) || v_novo || substr(v_def, v_fim + 1);
END
$mig$;
