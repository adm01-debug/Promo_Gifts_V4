-- 66 funcoes de public chamam unaccent() sem qualificar o schema. A extensao vive
-- em `extensions`, e 64 delas declaram SET search_path TO 'public' (ou so
-- 'public'), que nao inclui `extensions` ? qualquer caminho que as execute
-- estoura `function unaccent(text) does not exist`.
--
-- Caso vivo, reproduzido em producao (2026-12-12) ao rodar o backfill
-- 20260928213000: o UPDATE em products dispara trg_products_search_vector ->
-- products_search_vector_update(), que aborta a transacao inteira. Ou seja:
-- QUALQUER escrita em products que toque nome/descricao/meta_keywords quebra
-- em producao hoje, nao so o backfill.
--
-- Correcao: `ALTER FUNCTION ... SET search_path` so mexe no atributo de execucao
-- e preserva o corpo. Nao usa CREATE OR REPLACE, entao nao ha risco de reverter
-- definicao viva divergente do repo.
--
-- Rollback: supabase/rollbacks/20261212180000_rollback.sql

DO $u$
DECLARE
  r record;
  v_n int := 0;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosrc ~ '(^|[^.[:alnum:]_])unaccent\('
      AND NOT EXISTS (
        SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c
        WHERE c LIKE 'search_path=%extensions%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', r.sig);
    v_n := v_n + 1;
  END LOOP;
  RAISE NOTICE 'search_path ajustado em % funcoes', v_n;
END $u$;

DO $u$
DECLARE
  v_n int;
BEGIN
  SELECT count(*) INTO v_n
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosrc ~ '(^|[^.[:alnum:]_])unaccent\('
    AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c WHERE c LIKE 'search_path=%extensions%');
  IF v_n > 0 THEN
    RAISE EXCEPTION 'pos-check: % funcoes com unaccent() continuam fora de extensions', v_n;
  END IF;
END $u$;
