-- =============================================================================
-- Restaura o search_path de duas funcoes de produto que a 20261223130000 nao
-- alcanca: fn_update_product_search_vector() e
-- fn_xbz_populate_images_from_site(p_supplier_id uuid, p_force boolean).
-- Rollback: supabase/rollbacks/20261213124000_rollback.sql
--
-- CAUSA (medida em producao, nao suposta): as migrations Lovable 20260527193640 e
-- 20260529192405 fazem loop `ALTER FUNCTION ... SET search_path = public` em todas
-- as funcoes de public. Aplicadas em producao em 2026-12-12 (para zerar o gap
-- repo/ledger), achatam 383 funcoes. Entre elas products_search_vector_update()
-- e as duas funcoes corrigidas aqui: todas chamam unaccent(), que vive em
-- `extensions`. Com search_path=public, toda escrita que dispara esses caminhos
-- estoura `function unaccent(text) does not exist`.
--
-- EVIDENCIA REPRODUZIDA EM PRODUCAO (2026-12-13, transacao + rollback):
--   UPDATE public.products SET name = name WHERE id IN (...)
--   ERROR: function unaccent(text) does not exist
--   CONTEXT: PL/pgSQL function products_search_vector_update() line 3
-- Ou seja: cadastro, edicao e sincronizacao de produto estavam bloqueados.
--
-- Estas duas ficaram fora da 20261223130000 porque nao estao no retrato de
-- producao de 2026-12-11 (foram criadas/redefinidas depois) e hoje estao em `public`.
--
-- CORRECAO: so `ALTER FUNCTION ... SET search_path`. Nenhum corpo, dono, grant ou
-- SECURITY DEFINER muda; outros parametros de execucao (ex.: statement_timeout)
-- sao preservados. Funcao que ja tem `extensions` no search_path e ignorada
-- (idempotente); funcao que nao existe e ignorada com NOTICE.
-- =============================================================================

DO $repair$
DECLARE
  r record;
  v_n int := 0;
  v_skip int := 0;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig, p.proname
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('fn_update_product_search_vector',
                        'fn_xbz_populate_images_from_site')
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_proc p
       WHERE p.oid = r.sig
         AND EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c
                      WHERE c LIKE 'search_path=%extensions%')
    ) THEN
      RAISE NOTICE 'ignorada (search_path ja tem extensions): %', r.sig;
      v_skip := v_skip + 1;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', r.sig);
    RAISE NOTICE 'search_path restaurado: %', r.sig;
    v_n := v_n + 1;
  END LOOP;

  IF v_n = 0 AND v_skip = 0 THEN
    RAISE NOTICE 'nenhuma funcao alvo encontrada em public - nada a fazer';
  ELSE
    RAISE NOTICE 'search_path restaurado em % funcoes; % ignoradas', v_n, v_skip;
  END IF;
END
$repair$;

-- Pos-check: as duas funcoes alvo precisam ter `extensions` no search_path. Se
-- qualquer uma ficar de fora, a transacao inteira aborta e nada e aplicado.
-- (A varredura global das demais funcoes e responsabilidade da 20261223130000.)
DO $check$
DECLARE
  v_bad text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v_bad
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
   WHERE p.proname IN ('fn_update_product_search_vector',
                       'fn_xbz_populate_images_from_site')
     AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c
                      WHERE c LIKE 'search_path=%extensions%');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'pos-check: funcoes alvo ainda fora de extensions: %', v_bad;
  END IF;
  RAISE NOTICE 'pos-check OK: as funcoes de produto/XBZ tem extensions no search_path';
END
$check$;