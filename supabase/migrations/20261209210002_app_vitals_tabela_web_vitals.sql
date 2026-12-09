-- Migration: 20261209210002_app_vitals_tabela_web_vitals
-- Cria public.app_vitals (Web Vitals reais dos usuários) que record_app_vital() e
-- get_app_health_summary() já esperam e que nunca existiu em produção.
--
-- Rollback: supabase/rollbacks/20261209210002_rollback.sql
-- (remove o cron de retenção e a tabela; as duas funções ficam, só voltam a falhar como hoje.)
--
-- Causa (medida ao vivo em doufsxqlfjyuvxuezpln, 2026-12-09): to_regclass('public.app_vitals') = NULL.
--   - record_app_vital(...) (INSERT em app_vitals, EXECUTE só service_role) falharia se chamada.
--   - get_app_health_summary(_minutes) lê app_vitals na CTE de web_vitals: a RPC inteira do painel
--     "Saúde da Aplicação" (/admin/telemetria) estoura com "relation does not exist".
--
-- Desenho:
--   - Escrita só pela edge function app-vitals-ingest (service_role -> record_app_vital). Sem INSERT
--     para anon/authenticated e sem policy de escrita.
--   - Leitura: SELECT para authenticated com policy admin/dev (mesma guarda de get_app_health_summary,
--     que é SECURITY INVOKER e lê a tabela com os direitos de quem chama).
--   - Sem PII: page_url guarda só a rota normalizada (sem query string); user_agent é opcional.
--   - Retenção: 30 dias, cron semanal no mesmo padrão de kill_switch_hits_purge_weekly.

CREATE TABLE IF NOT EXISTS public.app_vitals ( -- soft-delete-exempt: append-only de telemetria, retenção de 30 dias por cron
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name  text NOT NULL CHECK (char_length(metric_name) BETWEEN 1 AND 32),
  metric_value double precision NOT NULL CHECK (metric_value >= 0),
  rating       text CHECK (rating IS NULL OR rating IN ('good', 'needs-improvement', 'poor')),
  request_id   text CHECK (request_id IS NULL OR char_length(request_id) <= 128),
  page_url     text CHECK (page_url IS NULL OR char_length(page_url) <= 512),
  user_agent   text CHECK (user_agent IS NULL OR char_length(user_agent) <= 512),
  user_id      uuid,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_vitals_created_at_metric
  ON public.app_vitals (created_at, metric_name);

ALTER TABLE public.app_vitals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.app_vitals FROM PUBLIC;
REVOKE ALL ON TABLE public.app_vitals FROM anon;
REVOKE ALL ON TABLE public.app_vitals FROM authenticated;
GRANT SELECT ON TABLE public.app_vitals TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.app_vitals TO service_role;

DROP POLICY IF EXISTS app_vitals_select_admin ON public.app_vitals;
CREATE POLICY app_vitals_select_admin ON public.app_vitals
  FOR SELECT TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR public.has_role((SELECT auth.uid()), 'dev'::public.app_role)
  );

COMMENT ON TABLE public.app_vitals IS
  'Web Vitals reais (LCP/CLS/INP/TTFB) enviados pelo front via edge app-vitals-ingest -> record_app_vital(). '
  'Sem PII (rota normalizada). Leitura só admin/dev (get_app_health_summary). Retenção 30 dias '
  '(cron app_vitals_purge_weekly).';

-- Retenção semanal de 30 dias (mesmo padrão de kill_switch_hits_purge_weekly).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'app_vitals_purge_weekly') THEN
    PERFORM cron.schedule(
      'app_vitals_purge_weekly',
      '20 4 * * 0',
      $cron$
        DELETE FROM public.app_vitals
        WHERE created_at < now() - interval '30 days';
      $cron$
    );
  END IF;
END $$;
