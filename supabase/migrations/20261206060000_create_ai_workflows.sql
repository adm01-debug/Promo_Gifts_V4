-- Migration: public.ai_workflows — persistência dos workflows orquestrados em /admin/workflows
--
-- Antes desta migration a tela /admin/workflows (WorkflowCanvas.tsx) guardava o
-- fluxo apenas em useState + crypto.randomUUID(): fechar a aba apagava tudo e o
-- botão "Ativar" não executava nada. Esta migration dá lastro real à tela:
-- definição (ai_workflows) + histórico de execuções (ai_workflow_runs).
--
-- O executor é a edge function `run-workflow` (JWT + role admin/supervisor/dev),
-- que grava cada etapa e o resultado final em ai_workflow_runs. Leitura é
-- liberada a authenticated (todo o painel /admin já é gated no front e na
-- matriz RBAC); escrita só por admin na RLS — o executor usa service_role.
--
-- Idempotente: CREATE TABLE IF NOT EXISTS + DROP POLICY IF EXISTS.
-- Reversível por supabase/rollbacks/20261206060000_rollback.sql

CREATE TABLE IF NOT EXISTS public.ai_workflows (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL DEFAULT 'Novo workflow'
              CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  status      text NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft', 'active', 'paused')),
  steps       jsonb NOT NULL DEFAULT '[]'::jsonb
              CHECK (jsonb_typeof(steps) = 'array'),
  created_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at  timestamptz,
  updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ai_workflows IS
  'Definições dos workflows multiagente de /admin/workflows. steps = array ordenado de {id,name,type,description,agentModel,prompt,config}. Execução em ai_workflow_runs via edge run-workflow.';

CREATE INDEX IF NOT EXISTS idx_ai_workflows_status_updated
  ON public.ai_workflows (status, updated_at DESC)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS set_ai_workflows_updated_at ON public.ai_workflows;
CREATE TRIGGER set_ai_workflows_updated_at
  BEFORE UPDATE ON public.ai_workflows
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.ai_workflow_runs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id      uuid NOT NULL REFERENCES public.ai_workflows(id) ON DELETE CASCADE,
  status           text NOT NULL DEFAULT 'running'
                   CHECK (status IN ('running', 'succeeded', 'failed')),
  input_text       text NOT NULL DEFAULT '' CHECK (char_length(input_text) <= 4000),
  output_text      text,
  error_message    text,
  step_results     jsonb NOT NULL DEFAULT '[]'::jsonb
                   CHECK (jsonb_typeof(step_results) = 'array'),
  duration_ms      integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  triggered_by     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz
);

COMMENT ON TABLE public.ai_workflow_runs IS
  'Histórico de execuções de ai_workflows. status=running é escrito no início; succeeded/failed no fim. step_results registra cada etapa (entrada, saída, modelo e duração).';

CREATE INDEX IF NOT EXISTS idx_ai_workflow_runs_workflow_created
  ON public.ai_workflow_runs (workflow_id, created_at DESC)
  WHERE deleted_at IS NULL;

ALTER TABLE public.ai_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_workflow_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_workflows_select_authenticated ON public.ai_workflows;
CREATE POLICY ai_workflows_select_authenticated
  ON public.ai_workflows FOR SELECT
  TO authenticated
  USING (deleted_at IS NULL);

DROP POLICY IF EXISTS ai_workflows_insert_admin ON public.ai_workflows;
CREATE POLICY ai_workflows_insert_admin
  ON public.ai_workflows FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND created_by = auth.uid());

DROP POLICY IF EXISTS ai_workflows_update_admin ON public.ai_workflows;
CREATE POLICY ai_workflows_update_admin
  ON public.ai_workflows FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS ai_workflows_delete_admin ON public.ai_workflows;
CREATE POLICY ai_workflows_delete_admin
  ON public.ai_workflows FOR DELETE
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS ai_workflow_runs_select_authenticated ON public.ai_workflow_runs;
CREATE POLICY ai_workflow_runs_select_authenticated
  ON public.ai_workflow_runs FOR SELECT
  TO authenticated
  USING (deleted_at IS NULL);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_workflows TO authenticated;
GRANT SELECT ON public.ai_workflow_runs TO authenticated;
GRANT ALL ON public.ai_workflows, public.ai_workflow_runs TO service_role;

-- se apaga uma linha de histórico, e o INSERT abaixo grava a linha do kill switch
-- Kill switch do executor (fail-open no helper; desabilitar aqui bloqueia a execução).
INSERT INTO public.system_kill_switches (switch_name, enabled, reason, legacy_message)
VALUES (
  'edge_run_workflow',
  true,
  'Kill switch para run-workflow — desabilitar para parar todas as execuções de workflow.',
  'A execução de workflows está temporariamente indisponível. Tente novamente em instantes.'
)
ON CONFLICT (switch_name) DO NOTHING;