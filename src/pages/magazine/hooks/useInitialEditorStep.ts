/**
 * useInitialEditorStep — ao abrir o editor, vai ao primeiro passo com pendência
 * (revista completa abre na geração). Roda uma única vez por montagem.
 * `skip` (ex.: `?applyTemplate`) tem precedência: aquele fluxo já escolhe o passo.
 */
import { useEffect, useRef, useState } from 'react';
import type { Magazine } from '@/types/magazine';
import { resolveInitialStep, type StepId } from '../utils/stepValidation';
import { reportEditorStep } from '../utils/editorStepStore';

/** Passo do editor; cada mudança fica registrada para o relatório de erro. */
export function useEditorStep(magazineId: string | undefined) {
  const state = useState<StepId>('identity');
  const [step] = state;
  useEffect(() => reportEditorStep(magazineId, step), [magazineId, step]);
  return state;
}

export function useInitialEditorStep(
  magazine: Magazine | null | undefined,
  steps: ReadonlyArray<{ id: StepId }>,
  setStep: (step: StepId) => void,
  skip: boolean,
): void {
  const appliedRef = useRef(false);
  useEffect(() => {
    if (appliedRef.current || !magazine || skip) return;
    appliedRef.current = true;
    const target = resolveInitialStep(
      magazine,
      steps.map((s) => s.id),
    );
    if (target !== 'identity') setStep(target);
    // `appliedRef` ja garante uma aplicacao por montagem, entao as deps podem ser
    // as reais (sem suprimir a regra): qualquer re-execucao sai no primeiro `if`.
  }, [magazine, steps, setStep, skip]);
}
