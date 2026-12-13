-- ============================================================================
-- ROLLBACK: 20261224170000_ci_vitality_monitor
-- Desfaz o monitor de vitalidade da CI: jobs, RPC dev, tabelas e o secret do cron.
-- Idempotente: pode rodar mais de uma vez.
-- ============================================================================

BEGIN;

DO $cron$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'cron.job ausente - nada a desagendar';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ci-vitality-monitor') THEN
    PERFORM cron.unschedule('ci-vitality-monitor');
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ci-vitality-retention') THEN
    PERFORM cron.unschedule('ci-vitality-retention');
  END IF;
END;
$cron$;

DROP FUNCTION IF EXISTS public.fn_dev_ci_vitality(integer);

DROP TABLE IF EXISTS public.ci_vitality_alerts;
DROP TABLE IF EXISTS public.ci_vitality_snapshots;

DELETE FROM vault.secrets WHERE name = 'CI_VITALITY_SECRET';

COMMIT;
