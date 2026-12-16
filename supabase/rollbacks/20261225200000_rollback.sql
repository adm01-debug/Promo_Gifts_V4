-- Rollback de 20261225200000_ipi_por_variacao_pela_prata.sql
-- Devolve o texto anterior das duas funcoes. A coluna da Prata e os valores de IPI ja corrigidos ficam: sao dado do
-- fornecedor, e dado de produto nao se apaga. Sem as funcoes novas a coluna apenas deixa de ser atualizada.
DO $rb$
DECLARE
  v_oid regprocedure;
  v_def text;
  v_md5 text;
BEGIN
  v_oid := 'public.fn_standardize_variant(uuid)'::regprocedure;
  v_def := pg_get_functiondef(v_oid);
  v_def := replace(v_def, $a$  v_ipi         numeric;
$a$, '');
  v_def := replace(v_def, $a$  -- IPI (%) da variacao: de-para ativo do fornecedor; senao a chave do feed. Fora de [0, 100] nao entra na Prata.
  v_ipi := public.fn_safe_num(COALESCE(NULLIF(TRIM(v_vss_assigns->>'supplier_ipi_rate'),''),
             CASE r.supplier_id WHEN v_XBZ THEN r.raw_data->>'IpiTaxa' WHEN v_SM THEN r.raw_data->>'ipi' END));
  IF v_ipi IS NOT NULL AND (v_ipi < 0 OR v_ipi > 100) THEN v_ipi := NULL; END IF;
$a$, '');
  v_def := replace(v_def, 'size_code,size_length_cm,size_width_cm,supplier_ipi_rate', 'size_code,size_length_cm,size_width_cm');
  v_def := replace(v_def, 'v_size_code,v_slen,v_swid,v_ipi', 'v_size_code,v_slen,v_swid');
  v_def := replace(v_def, $a$    supplier_ipi_rate=COALESCE(EXCLUDED.supplier_ipi_rate, pv.supplier_ipi_rate),
$a$, '');
  EXECUTE v_def;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '899de907fc250bdbbd6a5af07d5bcd21' THEN
    RAISE EXCEPTION 'rollback de fn_standardize_variant nao voltou ao texto anterior (md5 %)', v_md5;
  END IF;

  v_oid := 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure;
  v_def := pg_get_functiondef(v_oid);
  v_def := replace(v_def, 'sale_multiplier, cost_price_2, supplier_ipi_rate,', 'sale_multiplier, cost_price_2,');
  v_def := replace(v_def, 'COALESCE(v_mult, 1), v_cp2, pv.supplier_ipi_rate,', 'COALESCE(v_mult, 1), v_cp2,');
  v_def := replace(v_def, $a$        supplier_ipi_rate   = COALESCE(pv.supplier_ipi_rate, variant_supplier_sources.supplier_ipi_rate),
$a$, '');
  EXECUTE v_def;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '7644d2a4cbeecd3faf19660fc80fb92c' THEN
    RAISE EXCEPTION 'rollback de fn_promote_variants_of_parent nao voltou ao texto anterior (md5 %)', v_md5;
  END IF;
END
$rb$;
