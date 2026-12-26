-- Rollback de 20270102130000_estoque_asia_prata_vinculo_por_variante.sql
-- Volta fn_asia_stock_fast_sync ao texto anterior. Os estoques ja gravados ficam como estao.
DO $rb$
DECLARE
  v_oid constant regprocedure := 'public.fn_asia_stock_fast_sync(jsonb)'::regprocedure;
  v_bloco constant text := $b$
  -- Prata ligada a outra linha do Bronze (a do catalogo): casa pela variante ja resolvida.
  UPDATE _asia_fs f
     SET ppv_id = x.id
    FROM (SELECT DISTINCT ON (ppv.variant_id) ppv.variant_id, ppv.id
            FROM public.produtos_padronizacao_variantes ppv
           WHERE ppv.supplier_id = v_asia
             AND ppv.variant_id IN (SELECT variant_id FROM _asia_fs WHERE ppv_id IS NULL AND variant_id IS NOT NULL)
           ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id) x
   WHERE x.variant_id = f.variant_id AND f.ppv_id IS NULL;
$b$;
  v_md5 text;
BEGIN
  EXECUTE replace(pg_get_functiondef(v_oid), v_bloco, '');
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> 'e71c743953b6852db899d6111508d2ad' THEN
    RAISE EXCEPTION 'rollback nao voltou ao texto original (md5 %)', v_md5;
  END IF;
END
$rb$;
