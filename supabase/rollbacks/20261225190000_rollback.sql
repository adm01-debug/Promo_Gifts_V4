-- Rollback de 20261225190000_xbz_caixa_master_e_quantidade_da_proxima_chegada.sql
-- Desliga o de-para da caixa master (linhas ficam, inativas) e devolve a regra anterior da proxima chegada.
UPDATE public.supplier_field_mappings
   SET is_active = false, updated_at = now()
 WHERE supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND source_field LIKE 'CaixaMaster%';

DO $rb$
DECLARE
  v_oid constant regprocedure := 'public.fn_standardize_variant(uuid)'::regprocedure;
  v_def text;
  v_ini int;
  v_fim int;
  v_md5 text;
  v_velho constant text := $n$    v_nd1:=CASE WHEN r.raw_data->>'ReposicaoDataPrevista' IS NOT NULL AND LEFT(r.raw_data->>'ReposicaoDataPrevista',4)!='0001' THEN LEFT(r.raw_data->>'ReposicaoDataPrevista',10)::date ELSE NULL END;
    v_nq1:=CASE WHEN r.raw_data->>'QuantidadeDisponivelEstoquePrincipal' IS NOT NULL AND GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0))>GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0)) THEN GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0)-GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0))) ELSE NULL END;
$n$;
BEGIN
  v_def := pg_get_functiondef(v_oid);
  v_ini := position('    -- Proxima chegada informada pelo fornecedor' IN v_def);
  v_fim := position(E'\n\n  ELSIF r.supplier_id = v_ASIA THEN' IN v_def);
  IF v_ini = 0 OR v_fim <= v_ini THEN
    RAISE EXCEPTION 'trecho novo nao encontrado';
  END IF;
  EXECUTE left(v_def, v_ini - 1) || v_velho || substr(v_def, v_fim + 1);
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '6e3326e203d3b45bcc74865442263bb9' THEN
    RAISE EXCEPTION 'rollback nao voltou ao texto original (md5 %)', v_md5;
  END IF;
END
$rb$;
