/**
 * Ordem dos passos do Kit Builder e regra de navegação direta (P0 #49).
 */
import type { KitBuilderFlow, KitBuilderStep, KitState } from '@/lib/kit-builder';

export function getWizardSteps(flow: KitBuilderFlow): KitBuilderStep[] {
  return flow === 'items-first'
    ? ['items', 'box', 'personalization', 'summary']
    : ['box', 'items', 'personalization', 'summary'];
}

/**
 * Passo concluído é navegável; voltar a um passo anterior ao atual também
 * (como `prevStep`), para o "Corrigir" do checklist alcançar caixa/itens pendentes.
 */
export function canGoToStep(
  step: KitBuilderStep,
  currentStep: KitBuilderStep,
  completedSteps: KitBuilderStep[],
  flow: KitBuilderFlow,
): boolean {
  if (step === currentStep || completedSteps.includes(step)) return true;
  const steps = getWizardSteps(flow);
  return steps.indexOf(step) < steps.indexOf(currentStep);
}

/**
 * Contexto das travas de avanço por passo.
 *
 * Existe para o botão "Avançar" e o `nextStep()` usarem a MESMA regra. Antes o
 * `nextStep` exigia o kit inteiro válido para sair de "itens" (inclusive nome do
 * kit e personalização completa), enquanto o botão usava uma regra mais
 * frouxa (volume e compatibilidade). Resultado: o botão habilitava, o clique não
 * fazia nada e o vendedor não chegava ao passo de personalização para
 * completar o que faltava — dependia de "Trocar item" para entrar lá.
 */
export interface StepAdvanceContext {
  hasBox: boolean;
  selectedItemsCount: number;
  volumeUsagePercent: number;
  hasIncompatibleItem: boolean;
  /** Alguma pendência do checklist tem `target: 'personalization'`. */
  hasPersonalizationIssue: boolean;
  /** Pendência que não se resolve dentro da personalização (nome, preço de item...). */
  hasNonPersonalizationIssue: boolean;
}

/**
 * Sair de "itens" só exige composição válida (volume e compatibilidade): nome
 * do kit e personalização completa pertencem aos passos seguintes, então
 * não podem travar a entrada neles.
 */
export function canAdvanceFromStep(step: KitBuilderStep, context: StepAdvanceContext): boolean {
  switch (step) {
    case 'box':
      return context.hasBox;
    case 'items':
      return (
        context.selectedItemsCount > 0 &&
        (!context.hasBox || (context.volumeUsagePercent <= 100 && !context.hasIncompatibleItem))
      );
    case 'personalization':
      // Revisar a personalização não pode exigir o nome do kit nem o preço dos
      // itens: nada disso se resolve nesta tela, e com a trava antiga
      // (`kitIsValid`) o vendedor ficava preso aqui sem conseguir revisar nada.
      return !context.hasPersonalizationIssue;
    case 'summary':
      return !context.hasPersonalizationIssue && !context.hasNonPersonalizationIssue;
  }
}

/** Por que o "Continuar" do passo está desabilitado, nas palavras do vendedor. */
export function getStepBlockReason(
  step: KitBuilderStep,
  kit: Pick<KitState, 'items' | 'validationIssues' | 'volumeUsagePercent'>,
): string {
  const issues = kit.validationIssues ?? [];
  switch (step) {
    case 'box':
      return 'Escolha uma caixa para continuar.';
    case 'items': {
      if (kit.items.length === 0) return 'Adicione pelo menos um item para continuar.';
      if (kit.volumeUsagePercent > 100) {
        return 'Os itens passam do volume da caixa: remova itens ou escolha uma caixa maior.';
      }
      const incompatible = issues.find((issue) => issue.code === 'item_incompatible');
      return incompatible?.message ?? 'Há item que não cabe na caixa escolhida.';
    }
    case 'personalization':
    case 'summary': {
      const pending = issues.find((issue) => issue.target === 'personalization');
      return pending?.message ?? 'Há pendências no kit para resolver.';
    }
  }
}

/** Primeira etapa que impede abrir o resumo direto, ou `null` quando já pode. */
export function getReviewBlockingStep(
  flow: KitBuilderFlow,
  context: StepAdvanceContext,
): KitBuilderStep | null {
  const before = getWizardSteps(flow).filter((step) => step !== 'summary');
  return before.find((step) => !canAdvanceFromStep(step, context)) ?? null;
}

/** Etapa onde ficar depois de o percurso mudar: a primeira anterior sem escolha feita. */
export function firstStepMissingSelection(
  flow: KitBuilderFlow,
  current: KitBuilderStep,
  kit: { box: unknown; items: readonly unknown[] },
): KitBuilderStep {
  const steps = getWizardSteps(flow);
  const missing = steps
    .slice(0, steps.indexOf(current))
    .find((step) => (step === 'box' && !kit.box) || (step === 'items' && kit.items.length === 0));
  return missing ?? current;
}

/** O mesmo bloqueio nas palavras do vendedor, para o botão que abre o resumo. */
export function getReviewBlockReason(
  flow: KitBuilderFlow,
  kit: Pick<KitState, 'box' | 'items' | 'validationIssues' | 'volumeUsagePercent'>,
): string | null {
  const issues = kit.validationIssues ?? [];
  const step = getReviewBlockingStep(flow, {
    hasBox: !!kit.box,
    selectedItemsCount: kit.items.length,
    volumeUsagePercent: kit.volumeUsagePercent,
    hasIncompatibleItem: issues.some((issue) => issue.code === 'item_incompatible'),
    hasPersonalizationIssue: issues.some((issue) => issue.target === 'personalization'),
    hasNonPersonalizationIssue: issues.some((issue) => issue.target !== 'personalization'),
  });
  return step ? getStepBlockReason(step, kit) : null;
}
