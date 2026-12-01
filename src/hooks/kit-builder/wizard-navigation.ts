/**
 * Ordem dos passos do Kit Builder e regra de navegação direta (P0 #49).
 */
import type { KitBuilderFlow, KitBuilderStep } from '@/lib/kit-builder';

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
