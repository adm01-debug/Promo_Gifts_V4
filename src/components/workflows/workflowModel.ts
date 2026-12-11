/**
 * Modelo puro do canvas de /admin/workflows — tipos e transições de edição.
 *
 * Fica fora do componente para poder ser testado sem DOM e para que o hook de
 * persistência (useWorkflows) e o canvas compartilhem exatamente as mesmas
 * regras de adicionar/duplicar/reordenar/editar etapas.
 */
import { STEP_TYPES } from './workflowConstants';

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'agent' | 'condition' | 'output' | 'tool';
  description: string;
  agentModel?: string;
  prompt?: string;
  config: Record<string, unknown>;
}

export interface WorkflowDefinition {
  /** `null` = workflow ainda não salvo em `ai_workflows`. */
  id: string | null;
  name: string;
  description: string;
  steps: WorkflowStep[];
  status: 'active' | 'draft' | 'paused';
  updatedAt?: string;
}

export function createBlankDraft(): WorkflowDefinition {
  return {
    id: null,
    name: 'Novo workflow',
    description: 'Orquestração multiagente',
    steps: [],
    status: 'draft',
  };
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `step-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function addStepToDraft(
  draft: WorkflowDefinition,
  type: WorkflowStep['type'],
): WorkflowDefinition {
  const typeLabel = STEP_TYPES.find((t) => t.value === type)?.label ?? type;
  const step: WorkflowStep = {
    id: newId(),
    name: `${typeLabel} ${draft.steps.length + 1}`,
    type,
    description: '',
    agentModel: type === 'agent' || type === 'condition' ? 'google/gemini-2.5-flash' : undefined,
    prompt: type === 'agent' || type === 'condition' ? '' : undefined,
    config: {},
  };
  return { ...draft, steps: [...draft.steps, step] };
}

export function deleteStepFromDraft(draft: WorkflowDefinition, id: string): WorkflowDefinition {
  return { ...draft, steps: draft.steps.filter((s) => s.id !== id) };
}

export function duplicateStepInDraft(
  draft: WorkflowDefinition,
  step: WorkflowStep,
): WorkflowDefinition {
  const index = draft.steps.findIndex((s) => s.id === step.id);
  const copy: WorkflowStep = { ...step, id: newId(), name: `${step.name} (cópia)` };
  const steps = [...draft.steps];
  steps.splice(index === -1 ? steps.length : index + 1, 0, copy);
  return { ...draft, steps };
}

export function reorderStepsInDraft(
  draft: WorkflowDefinition,
  activeId: string,
  overId: string,
): WorkflowDefinition {
  const from = draft.steps.findIndex((s) => s.id === activeId);
  const to = draft.steps.findIndex((s) => s.id === overId);
  if (from === -1 || to === -1 || from === to) return draft;
  const steps = [...draft.steps];
  const [moved] = steps.splice(from, 1);
  steps.splice(to, 0, moved);
  return { ...draft, steps };
}

export function updateStepInDraft(
  draft: WorkflowDefinition,
  id: string,
  patch: Partial<WorkflowStep>,
): WorkflowDefinition {
  return {
    ...draft,
    steps: draft.steps.map((s) => (s.id === id ? { ...s, ...patch, id: s.id } : s)),
  };
}

export function canRun(draft: WorkflowDefinition): { ok: boolean; reason?: string } {
  if (!draft.id) return { ok: false, reason: 'Salve o workflow antes de executar' };
  if (draft.status !== 'active') return { ok: false, reason: 'Ative o workflow para executar' };
  if (draft.steps.length === 0) return { ok: false, reason: 'Adicione pelo menos uma etapa' };
  return { ok: true };
}