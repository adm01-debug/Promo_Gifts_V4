-- Rollback de 20260620190002 (faxina tier3b-b1: funções + views mortas).
-- Esta migration não usa evidence->>'phase' (diferente das demais da faxina) —
-- marca cada linha do manifesto com reason LIKE 'Tier3b-b1:%'. Restaura
-- exatamente esses objetos, não o session inteiro (compartilhado por 9
-- migrations da faxina de 2026-06-20).

BEGIN;

DO $$
DECLARE r RECORD; fn_bare TEXT; fn_args TEXT;
BEGIN
  -- Funções
  FOR r IN
    SELECT object_name
    FROM archive._cleanup_manifest
    WHERE session = 'claude-faxina-2026-06-20'
      AND object_type = 'function'
      AND reason LIKE 'Tier3b-b1:%'
  LOOP
    fn_bare := split_part(r.object_name, '(', 1);
    fn_args := (regexp_match(r.object_name, '^[^(]*\((.*)\)$'))[1];
    IF EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'archive' AND p.proname = fn_bare
        AND pg_get_function_identity_arguments(p.oid) = fn_args
    ) THEN
      EXECUTE format('ALTER FUNCTION archive.%I(%s) SET SCHEMA public', fn_bare, fn_args);
      RAISE NOTICE 'RESTORED function %(%)', fn_bare, fn_args;
    END IF;
  END LOOP;

  -- Views
  FOR r IN
    SELECT object_name
    FROM archive._cleanup_manifest
    WHERE session = 'claude-faxina-2026-06-20'
      AND object_type = 'view'
      AND reason LIKE 'Tier3b-b1:%'
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'archive' AND table_name = r.object_name)
       AND NOT EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = r.object_name) THEN
      EXECUTE format('ALTER VIEW archive.%I SET SCHEMA public', r.object_name);
      RAISE NOTICE 'RESTORED view %', r.object_name;
    END IF;
  END LOOP;
END $$;

COMMIT;
