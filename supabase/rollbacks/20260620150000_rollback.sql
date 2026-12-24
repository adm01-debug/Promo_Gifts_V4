-- Rollback de 20260620150000 (faxina tier1: tabelas órfãs + backups datados).
-- Restaura exatamente os objetos que ESTA migration moveu, via
-- archive._cleanup_manifest.evidence->>'phase' IN ('tier1_orphan','tier1_backup') —
-- não pelo session inteiro (compartilhado por 9 migrations da faxina de
-- 2026-06-20): não toca objetos arquivados por outra migration da mesma sessão.

BEGIN;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT object_name
    FROM archive._cleanup_manifest
    WHERE session = 'claude-faxina-2026-06-20'
      AND object_type = 'table'
      AND evidence->>'phase' IN ('tier1_orphan', 'tier1_backup')
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'archive' AND table_name = r.object_name)
       AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = r.object_name) THEN
      EXECUTE format('ALTER TABLE archive.%I SET SCHEMA public', r.object_name);
      RAISE NOTICE 'RESTORED table %', r.object_name;
    END IF;
  END LOOP;
END $$;

COMMIT;
