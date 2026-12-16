-- Migration: 20261225170000_estoque_asia_update_com_where
-- Rollback: supabase/rollbacks/20261225170000_rollback.sql
--
-- CAUSA (log do Postgres de 15/12/2026 19:55 UTC, chamada do n8n pela API REST):
--   fn_asia_stock_fast_sync tem dois UPDATE em _asia_fs (tabela temporaria) sem WHERE. A API REST liga o
--   safeupdate, que recusa: "UPDATE requires a WHERE clause" (21000). A funcao so e chamada pela API, entao
--   nunca concluiu desde a 20261220193000.
-- EFEITO MEDIDO (API do fornecedor x product_variants, so leitura): 233 de 1.282 variantes ativas com estoque
--   bem diferente do fornecedor; a rotina alcanca 226 delas.
--
-- CORRECAO: WHERE true nos dois comandos. Mesmo resultado, aceito pelo safeupdate.
-- Nao muda assinatura, grants, search_path, dados nem cron.

DO $mig$
DECLARE
  v_oid constant regprocedure := 'public.fn_asia_stock_fast_sync(jsonb)'::regprocedure;
  v_def text;
  v_md5 text;
  v_a constant text := $a$         other_qty = qty - LEAST(COALESCE(public.fn_safe_int(sd ->> 'qtd_estoque_em_sp'), qty), qty);$a$;
  v_b constant text := $b$  UPDATE _asia_fs SET main_qty = GREATEST(main_qty, 0), other_qty = GREATEST(other_qty, 0);$b$;
BEGIN
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '429837e58075c3f9bc300eb3e0d6d02f' THEN
    RAISE EXCEPTION 'deriva: fn_asia_stock_fast_sync(jsonb) vivo tem md5(prosrc) % (esperado 429837e58075c3f9bc300eb3e0d6d02f)', v_md5;
  END IF;
  v_def := pg_get_functiondef(v_oid);
  IF length(v_def) - length(replace(v_def, v_a, '')) <> length(v_a)
     OR length(v_def) - length(replace(v_def, v_b, '')) <> length(v_b) THEN
    RAISE EXCEPTION 'comandos sem WHERE nao encontrados exatamente uma vez';
  END IF;
  v_def := replace(v_def, v_a, rtrim(v_a, ';') || E'\n   WHERE true;');
  v_def := replace(v_def, v_b, rtrim(v_b, ';') || ' WHERE true;');
  EXECUTE v_def;
END
$mig$;
