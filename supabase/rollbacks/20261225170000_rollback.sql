-- Rollback de 20261225170000_estoque_asia_update_com_where.sql
-- Volta fn_asia_stock_fast_sync ao texto anterior. Os estoques ja gravados ficam como estao.
DO $rb$
DECLARE
  v_oid constant regprocedure := 'public.fn_asia_stock_fast_sync(jsonb)'::regprocedure;
  v_def text;
  v_md5 text;
BEGIN
  v_def := pg_get_functiondef(v_oid);
  v_def := replace(v_def, E'\n   WHERE true;', ';');
  v_def := replace(v_def, 'other_qty = GREATEST(other_qty, 0) WHERE true;', 'other_qty = GREATEST(other_qty, 0);');
  EXECUTE v_def;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '429837e58075c3f9bc300eb3e0d6d02f' THEN
    RAISE EXCEPTION 'rollback nao voltou ao texto original (md5 %)', v_md5;
  END IF;
END
$rb$;
