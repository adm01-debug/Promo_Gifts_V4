-- Rollback: 20261209210002_app_vitals_tabela_web_vitals
-- Remove o cron de retenção e a tabela (apaga as amostras de Web Vitals; telemetria descartável).
-- Efeito: record_app_vital() e get_app_health_summary() voltam ao estado anterior (falham por falta da tabela).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'app_vitals_purge_weekly') THEN
    PERFORM cron.unschedule('app_vitals_purge_weekly');
  END IF;
END $$;
DROP TABLE IF EXISTS public.app_vitals;
