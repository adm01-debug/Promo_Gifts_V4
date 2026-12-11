/**
 * useInitialEditorStep — ao abrir o editor, vai ao primeiro passo com pendência
 * (revista completa abre na geração). Roda uma única vez por montagem.
 * `skip` (ex.: `?applyTemplate`) tem precedência: aquele fluxo já escolhe o passo.
 */
import { useEffect, useRef } from 'react';
import type { Magazine } from '@/types/magazine';
import { resolveInitialStep, type StepId } from '../utils/stepValidation';

export function useInitialEditorStep(
  magazine: Magazine | null | undefined,
  steps: ReadonlyArray<{ id: StepId }>,
  setStep: (step: StepId) => void,
  skip: boolean,
): void {
  const appliedRef = useRef(false);
  const latest = useRef({ magazine, steps, setStep });
  latest.current = { magazine, steps, setStep };
  useEffect(() => {
    const { magazine: doc, steps: passos, setStep: irPara } = latest.current;
    if (appliedRef.current || !doc || skip) return;
    appliedRef.current = true;
    const target = resolveInitialStep(
      doc,
      passos.map((s) => s.id),
    );
    if (target !== 'identity') irPara(target);
  }, [magazine?.id, magazine?.title, magazine?.items?.length, skip]);
}
