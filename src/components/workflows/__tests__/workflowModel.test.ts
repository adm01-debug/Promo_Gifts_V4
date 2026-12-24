import { describe, it, expect } from 'vitest';
import {
  addStepToDraft,
  canRun,
  createBlankDraft,
  deleteStepFromDraft,
  duplicateStepInDraft,
  reorderStepsInDraft,
  updateStepInDraft,
  type WorkflowDefinition,
} from '@/components/workflows/workflowModel';

function draftWithSteps(): WorkflowDefinition {
  let draft: WorkflowDefinition = { ...createBlankDraft(), id: 'wf-1' };
  draft = addStepToDraft(draft, 'agent');
  draft = addStepToDraft(draft, 'condition');
  draft = addStepToDraft(draft, 'output');
  return draft;
}

describe('workflowModel', () => {
  it('addStepToDraft numera a etapa e aplica modelo só nos tipos que usam IA', () => {
    const draft = draftWithSteps();
    expect(draft.steps).toHaveLength(3);
    expect(draft.steps[0].name).toBe('Agente IA 1');
    expect(draft.steps[0].agentModel).toBe('google/gemini-2.5-flash');
    expect(draft.steps[2].name).toBe('Saída 3');
    expect(draft.steps[2].agentModel).toBeUndefined();
  });

  it('duplicateStepInDraft insere a cópia logo depois do original com id novo', () => {
    const draft = draftWithSteps();
    const original = draft.steps[0];
    const next = duplicateStepInDraft(draft, original);
    expect(next.steps).toHaveLength(4);
    expect(next.steps[1].id).not.toBe(original.id);
    expect(next.steps[1].name).toBe(`${original.name} (cópia)`);
    expect(next.steps[1].type).toBe(original.type);
  });

  it('reorderStepsInDraft move a etapa para a posição alvo e ignora ids desconhecidos', () => {
    const draft = draftWithSteps();
    const [a, b, c] = draft.steps;
    const next = reorderStepsInDraft(draft, c.id, a.id);
    expect(next.steps.map((s) => s.id)).toEqual([c.id, a.id, b.id]);
    expect(reorderStepsInDraft(draft, 'nao-existe', a.id)).toBe(draft);
  });

  it('updateStepInDraft aplica o patch sem permitir trocar o id', () => {
    const draft = draftWithSteps();
    const target = draft.steps[1];
    const next = updateStepInDraft(draft, target.id, {
      name: 'Checar orçamento',
      id: 'id-diferente',
      prompt: 'O texto está aprovado?',
    });
    expect(next.steps[1].name).toBe('Checar orçamento');
    expect(next.steps[1].id).toBe(target.id);
    expect(next.steps[1].prompt).toBe('O texto está aprovado?');
  });

  it('deleteStepFromDraft remove só a etapa pedida', () => {
    const draft = draftWithSteps();
    const next = deleteStepFromDraft(draft, draft.steps[1].id);
    expect(next.steps).toHaveLength(2);
    expect(next.steps.some((s) => s.id === draft.steps[1].id)).toBe(false);
  });

  it('canRun bloqueia rascunho, inativo e vazio, e libera workflow ativo com etapas', () => {
    expect(canRun(createBlankDraft()).ok).toBe(false);
    const saved = draftWithSteps();
    expect(canRun(saved).reason).toBe('Ative o workflow para executar');
    expect(canRun({ ...saved, status: 'active' }).ok).toBe(true);
    expect(canRun({ ...saved, status: 'active', steps: [] }).reason).toBe(
      'Adicione pelo menos uma etapa',
    );
  });
});