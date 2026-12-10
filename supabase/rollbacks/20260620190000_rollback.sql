-- Rollback de 20260620190000 (faxina tier1c: tabelas órfãs).
-- Restaura exatamente os objetos que ESTA migration moveu, via
-- archive._cleanup_manifest.evidence->>'phase' = 'tier1c_orphan' — não pelo
-- session inteiro (compartilhado por 9 migrations da faxina de 2026-06-20).

BEGIN;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT object_name
    FROM archive._cleanup_manifest
    WHERE session = 'claude-faxina-2026-06-20'
      AND object_type = 'table'
      AND evidence->>'phase' = 'tier1c_orphan'
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'archive' AND table_name = r.object_name)
       AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = r.object_name) THEN
      EXECUTE format('ALTER TABLE archive.%I SET SCHEMA public', r.object_name);
      RAISE NOTICE 'RESTORED table %', r.object_name;
    END IF;
  END LOOP;
END $$;

COMMIT;
