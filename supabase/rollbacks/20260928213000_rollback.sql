-- Rollback de 20260928213000_backfill_products_main_category_id
--
-- A migration e um UPDATE de dado, nao DDL: ela preenche
-- products.main_category_id = category_id onde main_category_id era NULL, e
-- grava updated_at = now() nas mesmas linhas, na mesma transacao. Nao ha como
-- distinguir, depois, uma linha preenchida pela migration de uma linha que ja
-- estava preenchida antes -- a nao ser pela janela de updated_at do apply.
--
-- Por isso este rollback EXIGE o instante UTC do apply, passado como variavel
-- psql, e se recusa a rodar sem ele:
--
--   psql "$DB_URL" -v ON_ERROR_STOP=1 \
--        -v apply_ts="2026-12-02 03:21:00+00" \
--        -f supabase/rollbacks/20260928213000_rollback.sql
--
-- O instante sai do log do run de db-apply-migration.yml que aplicou a versao
-- 20260928213000 (step de apply) e tambem do recibo em
-- supabase/MIGRATIONS_SYNC_LOG.md.
--
-- A janela e de 2 minutos a partir de apply_ts: a transacao da migration leva
-- menos que isso (UPDATE de algumas centenas de linhas) e now() e constante
-- dentro dela.
--
-- RISCO ACEITO: se outro processo gravou main_category_id = category_id na
-- mesma janela de 2 minutos, essa linha tambem volta a NULL. Em 2026-12-02 o
-- unico writer regular de main_category_id e fn_sync_main_category_from_pca
-- (trigger de product_category_assignments). Rodar o rollback fora de janela de
-- importacao.

\if :{?apply_ts}
\else
  \echo 'ERRO: passe -v apply_ts="YYYY-MM-DD HH:MM:SS+00" (instante UTC do apply).'
  \quit 1
\endif

BEGIN;

-- Mesmos GUCs transacao-locais da migration: nao disparar os triggers de
-- classificacao/automacao nem marcar locked_fields por edicao manual.
SELECT set_config('app.write_source',     'pipeline', true);
SELECT set_config('app.bulk_import_mode', 'true',     true);

UPDATE public.products
SET    main_category_id = NULL
WHERE  main_category_id = category_id
  AND  updated_at >= :'apply_ts'::timestamptz
  AND  updated_at <  :'apply_ts'::timestamptz + interval '2 minutes';

DO $$
DECLARE
  v_back integer;
BEGIN
  SELECT count(*) INTO v_back
  FROM public.products
  WHERE main_category_id IS NULL AND category_id IS NOT NULL;
  RAISE NOTICE 'rollback 20260928213000: % produto(s) com main_category_id NULL e category_id preenchido', v_back;
END $$;

COMMIT;
