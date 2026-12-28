/**
 * Persistência e execução dos workflows de /admin/workflows.
 *
 * Antes deste hook, WorkflowCanvas.tsx guardava a definição só em useState: o
 * nome, as etapas e o status sumiam ao fechar a aba e o botão "Ativar" não
 * executava nada. Aqui a definição vive em `ai_workflows` e a execução é feita
 * pela edge function `run-workflow`, com histórico em `ai_workflow_runs`.
 */
import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import {
  addStepToDraft,
  createBlankDraft,
  deleteStepFromDraft,
  duplicateStepInDraft,
  reorderStepsInDraft,
  updateStepInDraft,
  type WorkflowDefinition,
  type WorkflowStep,
} from '@/components/workflows/workflowModel';

export interface WorkflowRunStep {
  step_id: string;
  name: string;
  type: string;
  status: 'failed' | 'ok' | 'skipped';
  model?: string;
  duration_ms: number;
  output?: string;
  detail?: string;
}

export interface WorkflowRun {
  id: string;
  workflow_id: string;
  status: 'failed' | 'running' | 'succeeded';
  input_text: string;
  output_text: string | null;
  error_message: string | null;
  step_results: WorkflowRunStep[];
  duration_ms: number | null;
  created_at: string;
  finished_at: string | null;
}

// Espelha exatamente o que a query .select() devolve. status e steps sao
// estreitados em normalizeRow, nao aqui.
type WorkflowRow = {
  id: string;
  name: string;
  description: string;
  status: string;
  steps: Json;
  updated_at: string;
};

const WORKFLOWS_KEY = ['ai-workflows'] as const;

/**
 * `steps` e `step_results` sao jsonb: o banco devolve `Json` e nao o tipo da UI.
 * O guard troca o double-cast por uma checagem de verdade na borda.
 */
function isWorkflowSteps(value: unknown): value is WorkflowStep[] {
  return Array.isArray(value);
}

/** Ida: o round-trip garante que so JSON valido chega na coluna jsonb. */
function stepsToJsonb(steps: WorkflowStep[]) {
  return JSON.parse(JSON.stringify(steps));
}

function normalizeRow(row: WorkflowRow): WorkflowDefinition {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    status: row.status as WorkflowDefinition['status'],
    steps: isWorkflowSteps(row.steps) ? row.steps : [],
    updatedAt: row.updated_at,
  };
}

export function useWorkflows() {
  const qc = useQueryClient();

  const listQuery = useQuery({
    queryKey: WORKFLOWS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_workflows')
        .select('id, name, description, status, steps, updated_at')
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map(normalizeRow);
    },
  });

  const workflows = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const [draft, setDraft] = useState<WorkflowDefinition | null>(null);

  const selected = useMemo<WorkflowDefinition>(
    () => draft ?? workflows[0] ?? createBlankDraft(),
    [draft, workflows],
  );

  const persist = useMutation({
    mutationFn: async (workflow: WorkflowDefinition) => {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id ?? null;
      if (!workflow.id) {
        const { data, error } = await supabase
          .from('ai_workflows')
          .insert({
            name: workflow.name,
            description: workflow.description,
            status: workflow.status,
            steps: stepsToJsonb(workflow.steps),
            created_by: userId,
            updated_by: userId,
          })
          .select('id, name, description, status, steps, updated_at')
          .single();
        if (error) throw error;
        return normalizeRow(data);
      }
      const { data, error } = await supabase
        .from('ai_workflows')
        .update({
          name: workflow.name,
          description: workflow.description,
          status: workflow.status,
          steps: stepsToJsonb(workflow.steps),
          updated_by: userId,
        })
        .eq('id', workflow.id)
        .select('id, name, description, status, steps, updated_at')
        .single();
      if (error) throw error;
      return normalizeRow(data);
    },
    onSuccess: (saved) => {
      setDraft(saved);
      qc.invalidateQueries({ queryKey: WORKFLOWS_KEY });
      toast.success('Workflow salvo');
    },
    onError: (err: Error) => {
      logger.error('[useWorkflows] falha ao salvar', err);
      toast.error('Não foi possível salvar o workflow.');
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      // Soft-delete (política docs/db/POLITICA_SOFT_DELETE.md): o histórico de
      // execuções continua no banco para auditoria.
      const { error } = await supabase
        .from('ai_workflows')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      setDraft(null);
      qc.invalidateQueries({ queryKey: WORKFLOWS_KEY });
      toast.success('Workflow excluído');
    },
    onError: (err: Error) => {
      logger.error('[useWorkflows] falha ao excluir', err);
      toast.error('Não foi possível excluir o workflow.');
    },
  });

  const runsQuery = useQuery({
    queryKey: [...WORKFLOWS_KEY, selected.id, 'runs'],
    enabled: !!selected.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_workflow_runs')
        .select(
          'id, workflow_id, status, input_text, output_text, error_message, step_results, duration_ms, created_at, finished_at',
        )
        .eq('workflow_id', selected.id ?? '')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Edições locais do rascunho: cada ação é otimista e o "Salvar" confirma.
  const editDraft = useCallback(
    (updater: (prev: WorkflowDefinition) => WorkflowDefinition) => {
      setDraft((prev) => updater(prev ?? selected));
    },
    [selected],
  );

  const addStep = useCallback(
    (type: WorkflowStep['type']) => {
      let label = '';
      setDraft((prev) => {
        const base = prev ?? selected;
        const next = addStepToDraft(base, type);
        label = next.steps[next.steps.length - 1]?.name ?? '';
        return next;
      });
      if (label) toast.success(`Etapa "${label}" adicionada — salve para confirmar`);
    },
    [selected],
  );

  const deleteStep = useCallback(
    (id: string) => {
      setDraft((prev) => deleteStepFromDraft(prev ?? selected, id));
    },
    [selected],
  );

  const duplicateStep = useCallback(
    (step: WorkflowStep) => {
      setDraft((prev) => duplicateStepInDraft(prev ?? selected, step));
      toast.success('Etapa duplicada — salve para confirmar');
    },
    [selected],
  );

  const reorder = useCallback(
    (fromId: string, toId: string) => {
      setDraft((prev) => reorderStepsInDraft(prev ?? selected, fromId, toId));
    },
    [selected],
  );

  const updateStep = useCallback(
    (id: string, patch: Partial<WorkflowStep>) => {
      setDraft((prev) => updateStepInDraft(prev ?? selected, id, patch));
      toast.success('Etapa atualizada — salve para confirmar');
    },
    [selected],
  );

  const updateMeta = useCallback(
    (patch: Partial<Pick<WorkflowDefinition, 'description' | 'name' | 'status'>>) => {
      setDraft((prev) => ({ ...(prev ?? selected), ...patch }));
    },
    [selected],
  );

  const run = useMutation({
    mutationFn: async (input: string) => {
      if (!selected.id) throw new Error('Salve o workflow antes de executar');
      // A causa real (workflow inativo, sem etapas) vem no corpo da resposta
      // 4xx: sem `preserveErrorData` o usuário só veria o texto genérico do wrapper.
      const { data, error } = await invokeEdge<{ error?: string }>('run-workflow', {
        body: { workflow_id: selected.id, input },
        op: 'run-workflow.executar',
        preserveErrorData: true,
        timeoutMs: 120_000,
      });
      const payload = data as { error?: string } | null;
      if (error) {
        throw new Error(payload?.error ?? error.message);
      }
      if (payload?.error) throw new Error(payload.error);
      return payload;
    },
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: [...WORKFLOWS_KEY, selected.id, 'runs'] });
      toast.success('Workflow executado');
      return result;
    },
    onError: (err: Error) => {
      logger.error('[useWorkflows] execução falhou', err);
      toast.error('A execução do workflow falhou.');
    },
  });

  const isDirty = useMemo(() => {
    if (!draft) return false;
    if (!draft.id)
      return draft.steps.length > 0 || draft.name.trim() !== '' || draft.description.trim() !== '';
    const persisted = workflows.find((w) => w.id === draft.id);
    if (!persisted) return true;
    return (
      persisted.name !== draft.name ||
      persisted.description !== draft.description ||
      persisted.status !== draft.status ||
      JSON.stringify(persisted.steps) !== JSON.stringify(draft.steps)
    );
  }, [draft, workflows]);

  return {
    workflows,
    selected,
    isLoading: listQuery.isLoading,
    isError: listQuery.isError,
    error: listQuery.error,
    refetch: listQuery.refetch,
    isDirty,
    save: () => persist.mutate(selected),
    isSaving: persist.isPending,
    remove: () => selected.id && remove.mutate(selected.id),
    select: (id: string) => setDraft(workflows.find((w) => w.id === id) ?? null),
    createNew: () => setDraft(createBlankDraft()),
    addStep,
    deleteStep,
    duplicateStep,
    reorder,
    updateStep,
    updateMeta,
    editDraft,
    run: run.mutateAsync,
    isRunning: run.isPending,
    runs: runsQuery.data ?? [],
    runsLoading: runsQuery.isLoading,
  };
}
