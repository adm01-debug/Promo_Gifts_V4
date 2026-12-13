-- Cron de alerta de falha do CRM (`crm-callback-alerts`).
--
-- A edge existe desde 2026-12-05 (o SQL manual `docs/sql/crm_callback_alerts_cron.sql`
-- nunca foi aplicado): em 24/12 não havia job `crm_callback_alerts` em `cron.job`
-- nem a chave `crm_callback_alerts` em `system_settings`. Medido no banco canônico:
-- 111 eventos em `crm_callback_events`, sendo 62 com `result='error'` (56%), e nenhum
-- alerta disparado contra a queda.
--
-- Autenticação: `x-cron-secret` = vault `CRON_SECRET` (padrão dos crons do projeto,
-- o mesmo dos 14 jobs que já usam esse segredo). O Bearer service_role continua válido
-- na edge para chamada manual.
--
-- Fail-loud: qualquer pré-requisito ausente levanta exceção. Silêncio aqui foi
-- exatamente o que deixou o alerta órfão por 19 dias.

INSERT INTO public.system_settings (key, value, description, updated_at)
VALUES (
  'crm_callback_alerts',
  jsonb_build_object(
    'window_minutes', 5,
    'min_events', 5,
    'failure_pct_warn', 20,
    'failure_pct_error', 40,
    'exhausted_abs_error', 3
  ),
  'Limiares de alerta para crm-callback-alerts (varredura por janela).',
  now()
)
ON CONFLICT (key) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE EXCEPTION 'crm_callback_alerts: pg_cron e pg_net são obrigatórios';
  END IF;

  IF public.get_edge_functions_base_url() IS NULL THEN
    RAISE EXCEPTION 'crm_callback_alerts: base URL das edge functions não resolve';
  END IF;

  IF public.get_edge_function_secret('CRON_SECRET') IS NULL THEN
    RAISE EXCEPTION 'crm_callback_alerts: vault sem CRON_SECRET';
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'crm_callback_alerts') THEN
    PERFORM cron.unschedule('crm_callback_alerts');
  END IF;
END $$;

SELECT cron.schedule(
  'crm_callback_alerts',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := public.get_edge_functions_base_url() || '/functions/v1/crm-callback-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', public.get_edge_function_secret('CRON_SECRET')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
  $cron$
);

