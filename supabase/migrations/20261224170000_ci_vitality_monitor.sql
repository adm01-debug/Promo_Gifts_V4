-- ============================================================================
-- MIGRATION: 20261224170000_ci_vitality_monitor.sql
-- Item do catalogo: anexo A linha 476 - "Monitor de vitalidade da CI rodando fora
-- do GitHub Actions (alerta quando todo run vira startup_failure ou nenhum run
-- conclui em N horas)".
--
-- Por que fora do Actions: em 2026-12-02 a CI morreu por inteiro (padrao de
-- terceiro removido) e nenhuma guarda dentro do proprio Actions podia avisar,
-- porque o Actions era exatamente o que estava quebrado. Ver
-- docs/postmortems/POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md ("Proximos passos",
-- item 1).
--
-- Desenho:
--   1) cron `ci-vitality-monitor` (a cada hora) chama a edge `ci-vitality-monitor`
--      com x-cron-secret (Vault: CI_VITALITY_SECRET);
--   2) a edge consulta a API publica do GitHub (repositorio publico: nao precisa
--      de token) e grava um snapshot em ci_vitality_snapshots;
--   3) veredito != ok abre (ou mantem) UMA linha em ci_vitality_alerts por
--      veredito (indice unico parcial); veredito ok fecha as linhas abertas;
--   4) a tela /admin/status le tudo por fn_dev_ci_vitality (dev-only).
--
-- Rollback: supabase/rollbacks/20261224170000_rollback.sql
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1) Historico de verificacoes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ci_vitality_snapshots (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repo                  text NOT NULL,
  checked_at            timestamptz NOT NULL DEFAULT now(),
  verdict               text NOT NULL,
  reason                text NOT NULL,
  runs_total            integer NOT NULL DEFAULT 0,
  runs_em_fila          integer NOT NULL DEFAULT 0,
  runs_fila_antiga      integer NOT NULL DEFAULT 0,
  runs_startup_failure  integer NOT NULL DEFAULT 0,
  horas_sem_sucesso     numeric,
  workflows_sem_sucesso jsonb NOT NULL DEFAULT '[]'::jsonb,
  detalhe               jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT ci_vitality_snapshots_verdict_check
    CHECK (verdict IN ('ok', 'fila_travada', 'startup_failure', 'sem_sucesso', 'api_indisponivel'))
);

COMMENT ON TABLE public.ci_vitality_snapshots IS
  'Uma linha por verificacao do monitor de vitalidade da CI (ci-vitality-monitor). '
  'Service_role-only; leitura para a tela por fn_dev_ci_vitality.';

CREATE INDEX IF NOT EXISTS ci_vitality_snapshots_repo_checked_idx
  ON public.ci_vitality_snapshots (repo, checked_at DESC);

-- ---------------------------------------------------------------------------
-- 2) Alertas (um aberto por veredito)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ci_vitality_alerts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repo        text NOT NULL,
  verdict     text NOT NULL,
  reason      text NOT NULL,
  aberto_em   timestamptz NOT NULL DEFAULT now(),
  resolvido_em timestamptz,
  snapshot_id uuid REFERENCES public.ci_vitality_snapshots(id) ON DELETE SET NULL,
  detalhe     jsonb NOT NULL DEFAULT '{}'::jsonb
);

COMMENT ON TABLE public.ci_vitality_alerts IS
  'Alertas de vitalidade da CI. No maximo um aberto por (repo, veredito); fechado '
  'automaticamente quando a verificacao seguinte volta a ok.';

CREATE UNIQUE INDEX IF NOT EXISTS ci_vitality_alerts_um_aberto_idx
  ON public.ci_vitality_alerts (repo, verdict)
  WHERE resolvido_em IS NULL;

CREATE INDEX IF NOT EXISTS ci_vitality_alerts_aberto_idx
  ON public.ci_vitality_alerts (repo, aberto_em DESC)
  WHERE resolvido_em IS NULL;

-- ---------------------------------------------------------------------------
-- 3) Acesso: service_role apenas (edge) + RPC dev-only para a tela
-- ---------------------------------------------------------------------------
ALTER TABLE public.ci_vitality_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ci_vitality_alerts    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ci_vitality_snapshots_service_only ON public.ci_vitality_snapshots;
CREATE POLICY ci_vitality_snapshots_service_only
  ON public.ci_vitality_snapshots FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS ci_vitality_alerts_service_only ON public.ci_vitality_alerts;
CREATE POLICY ci_vitality_alerts_service_only
  ON public.ci_vitality_alerts FOR ALL TO service_role
  USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.ci_vitality_snapshots FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ci_vitality_alerts    FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.ci_vitality_snapshots TO service_role;
GRANT ALL ON TABLE public.ci_vitality_alerts    TO service_role;

-- ---------------------------------------------------------------------------
-- 4) Leitura dev-only para /admin/status
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_dev_ci_vitality(p_limit integer DEFAULT 24)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $fn$
DECLARE
  v_uid   uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 24), 1), 200);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'snapshots', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', s.id,
               'checked_at', s.checked_at,
               'verdict', s.verdict,
               'reason', s.reason,
               'runs_total', s.runs_total,
               'runs_em_fila', s.runs_em_fila,
               'runs_fila_antiga', s.runs_fila_antiga,
               'runs_startup_failure', s.runs_startup_failure,
               'horas_sem_sucesso', s.horas_sem_sucesso,
               'workflows_sem_sucesso', s.workflows_sem_sucesso,
               'detalhe', s.detalhe
             ) ORDER BY s.checked_at DESC)
        FROM (
          SELECT * FROM public.ci_vitality_snapshots ORDER BY checked_at DESC LIMIT v_limit
        ) s
    ), '[]'::jsonb),
    'alerts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', a.id,
               'verdict', a.verdict,
               'reason', a.reason,
               'aberto_em', a.aberto_em,
               'resolvido_em', a.resolvido_em,
               'detalhe', a.detalhe
             ) ORDER BY a.aberto_em DESC)
        FROM (
          SELECT * FROM public.ci_vitality_alerts
           WHERE resolvido_em IS NULL
           ORDER BY aberto_em DESC LIMIT v_limit
        ) a
    ), '[]'::jsonb)
  );
END;
$fn$;

COMMENT ON FUNCTION public.fn_dev_ci_vitality(integer) IS
  'Snapshots + alertas abertos do monitor de vitalidade da CI para /admin/status. '
  'Somente papel dev (42501 para os demais). As tabelas seguem service_role-only.';

REVOKE ALL ON FUNCTION public.fn_dev_ci_vitality(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_ci_vitality(integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5) Secret do cron (x-cron-secret) - fail-closed se ausente
-- ---------------------------------------------------------------------------
DO $vault$
DECLARE
  v_existe text;
BEGIN
  SELECT decrypted_secret INTO v_existe
    FROM vault.decrypted_secrets
   WHERE name = 'CI_VITALITY_SECRET'
   LIMIT 1;

  IF v_existe IS NULL THEN
    PERFORM vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'CI_VITALITY_SECRET',
      'x-cron-secret do cron ci-vitality-monitor (monitor de vitalidade da CI)'
    );
    RAISE NOTICE 'CI_VITALITY_SECRET criado no Vault';
  ELSE
    RAISE NOTICE 'CI_VITALITY_SECRET ja existe no Vault (mantido)';
  END IF;
END;
$vault$;

-- ---------------------------------------------------------------------------
-- 6) Cron: monitor horario + retencao diaria
-- ---------------------------------------------------------------------------
DO $cron$
DECLARE
  v_url text;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'cron.job ausente (ambiente de replay) - jobs nao agendados';
    RETURN;
  END IF;

  BEGIN
    v_url := public.get_edge_functions_base_url();
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Base URL das Edge Functions nao configurada (app.edge_functions_base_url ou Vault EDGE_FUNCTIONS_BASE_URL): %', SQLERRM;
  END;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ci-vitality-monitor') THEN
    PERFORM cron.unschedule('ci-vitality-monitor');
  END IF;

  PERFORM cron.schedule(
    'ci-vitality-monitor',
    '53 * * * *',
    format(
      $CMD$SELECT net.http_post(url:='%s/functions/v1/ci-vitality-monitor',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CI_VITALITY_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=30000)$CMD$,
      v_url
    )
  );

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ci-vitality-retention') THEN
    PERFORM cron.unschedule('ci-vitality-retention');
  END IF;

  PERFORM cron.schedule(
    'ci-vitality-retention',
    '27 4 * * *',
    $CMD$DELETE FROM public.ci_vitality_snapshots WHERE checked_at < now() - interval '30 days'; DELETE FROM public.ci_vitality_alerts WHERE resolvido_em IS NOT NULL AND resolvido_em < now() - interval '90 days';$CMD$
  );

  -- Pos-condicoes
  IF NOT EXISTS (
    SELECT 1 FROM cron.job
     WHERE jobname = 'ci-vitality-monitor'
       AND command ILIKE '%CI_VITALITY_SECRET%'
       AND command ILIKE '%ci-vitality-monitor%'
  ) THEN
    RAISE EXCEPTION 'Pos-condicao falhou: job ci-vitality-monitor nao chama a edge com CI_VITALITY_SECRET';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ci-vitality-retention') THEN
    RAISE EXCEPTION 'Pos-condicao falhou: job ci-vitality-retention nao foi criado';
  END IF;

  RAISE NOTICE 'cron ci-vitality-monitor (hora em hora) e ci-vitality-retention agendados';
END;
$cron$;

COMMIT;
