-- Rollback de 20261225150000_estoque_xbz_volta_a_ler_o_catalogo.sql
-- Retira o PASSO 0 de fn_xbz_stock_fast_sync_v3. Os estoques ja gravados ficam como estao.
DO $rb$
DECLARE
  v_def text;
  v_ini int;
  v_fim int;
BEGIN
  v_def := pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure);
  v_ini := position('  -- PASSO 0: o numero vivo' in v_def);
  v_fim := position('  -- PASSO 1: Bronze' in v_def);
  IF v_ini = 0 OR v_fim <= v_ini THEN
    RAISE EXCEPTION 'PASSO 0 nao encontrado';
  END IF;
  EXECUTE left(v_def, v_ini - 1) || substr(v_def, v_fim);
END
$rb$;
