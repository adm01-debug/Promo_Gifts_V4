/**
 * Percurso e etapa do montador na URL (`?flow=items&step=personalization`), para o
 * voltar e o avançar do navegador andarem pelas etapas.
 */
import { useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { canGoToStep, getWizardSteps } from '@/hooks/kit-builder/wizard-navigation';
import { KIT_EDITOR_KEY_STATE, readKitEditorKey } from '@/lib/kit-builder/editor-key';
import type { KitBuilderFlow, KitBuilderStep } from '@/lib/kit-builder/types';

const STEPS: readonly KitBuilderStep[] = ['box', 'items', 'personalization', 'summary'];

export function parseKitStep(value: string | null): KitBuilderStep | null {
  return STEPS.find((step) => step === value) ?? null;
}

interface KitStepUrlParams {
  /** Falso na tela inicial e enquanto o kit salvo carrega. */
  enabled: boolean;
  currentStep: KitBuilderStep;
  completedSteps: KitBuilderStep[];
  flow: KitBuilderFlow;
  canProceed: boolean;
  goToStep: (step: KitBuilderStep) => void;
  nextStep: () => void;
}

export function useKitStepUrl({
  enabled,
  currentStep,
  completedSteps,
  flow,
  canProceed,
  goToStep,
  nextStep,
}: KitStepUrlParams) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const urlStep = parseKitStep(searchParams.get('step'));
  const flowParam = flow === 'items-first' ? 'items' : 'box';
  const previous = useRef<{
    enabled: boolean;
    flow: string;
    step: KitBuilderStep;
    urlStep: KitBuilderStep | null;
  } | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { enabled, flow: flowParam, step: currentStep, urlStep };
    if (!enabled) return;
    if (urlStep === currentStep && searchParams.get('flow') === flowParam) return;

    const write = (replace: boolean) => {
      const next = new URLSearchParams(searchParams);
      next.set('flow', flowParam);
      next.set('step', currentStep);
      const state: unknown = location.state;
      setSearchParams(next, {
        replace,
        state: {
          ...(typeof state === 'object' ? state : null),
          [KIT_EDITOR_KEY_STATE]: readKitEditorKey(state) ?? location.key,
        },
      });
    };
    /** Vai à etapa pedida pela URL pelas mesmas regras dos botões do wizard. */
    const follow = (step: KitBuilderStep): boolean => {
      if (canGoToStep(step, currentStep, completedSteps, flow)) {
        goToStep(step);
        return true;
      }
      const steps = getWizardSteps(flow);
      if (canProceed && steps[steps.indexOf(currentStep) + 1] === step) {
        nextStep();
        return true;
      }
      return false;
    };

    // Primeira vez no editor: recarga volta à etapa da URL; senão a URL só acompanha.
    if (!before?.enabled) {
      if (!urlStep || urlStep === currentStep || !follow(urlStep)) write(true);
      return;
    }
    const urlChanged = before.urlStep !== urlStep;
    const stepChanged = before.step !== currentStep;
    if (urlChanged && !stepChanged) {
      // Voltar/avançar do navegador.
      if (!urlStep || urlStep === currentStep || !follow(urlStep)) write(true);
    } else if (stepChanged) {
      write(false);
    } else if (before.flow !== flowParam) {
      write(true);
    }
  }, [
    enabled,
    currentStep,
    completedSteps,
    flow,
    flowParam,
    urlStep,
    canProceed,
    goToStep,
    nextStep,
    searchParams,
    setSearchParams,
    location.key,
    location.state,
  ]);
}

/**
 * "Novo kit" não pode continuar apontando para o kit, o modelo ou o produto da
 * URL. Mantém a chave do editor, para não remontar a tela.
 */
export function useKitUrlCleanup() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  return () => {
    const next = new URLSearchParams(searchParams);
    for (const key of ['kit', 'origin', 'product', 'template']) next.delete(key);
    if (next.toString() === searchParams.toString()) return;
    const state: unknown = location.state;
    setSearchParams(next, {
      replace: true,
      state: {
        ...(typeof state === 'object' ? state : null),
        [KIT_EDITOR_KEY_STATE]: readKitEditorKey(state) ?? location.key,
      },
    });
  };
}
