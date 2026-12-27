import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { useState, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { useKitStepUrl } from '@/hooks/kit-builder/useKitStepUrl';
import type { KitBuilderStep } from '@/lib/kit-builder/types';

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/montar-kit']}>{children}</MemoryRouter>
);

function useHarness() {
  const [step, setStep] = useState<KitBuilderStep>('box');
  const [enabled, setEnabled] = useState(false);
  useKitStepUrl({
    enabled,
    currentStep: step,
    completedSteps: ['box'],
    flow: 'box-first',
    canProceed: true,
    goToStep: setStep,
    nextStep: () => setStep('items'),
  });
  return { step, setStep, setEnabled, location: useLocation(), navigate: useNavigate() };
}

describe('useKitStepUrl', () => {
  it('não mexe na URL na tela inicial', () => {
    const { result } = renderHook(useHarness, { wrapper });
    expect(result.current.location.search).toBe('');
  });

  it('grava a etapa e o voltar e avançar do navegador andam por elas', () => {
    const { result } = renderHook(useHarness, { wrapper });
    act(() => result.current.setEnabled(true));
    expect(result.current.location.search).toBe('?flow=box&step=box');

    act(() => result.current.setStep('items'));
    expect(result.current.location.search).toBe('?flow=box&step=items');

    act(() => {
      result.current.navigate(-1);
    });
    expect(result.current.step).toBe('box');

    act(() => {
      result.current.navigate(1);
    });
    expect(result.current.step).toBe('items');
  });

  it('leva a chave do editor no histórico para a rota não remontar', () => {
    const { result } = renderHook(useHarness, { wrapper });
    act(() => result.current.setEnabled(true));
    const first: unknown = result.current.location.state;
    act(() => result.current.setStep('items'));

    expect(first).toEqual({ kitEditorKey: 'default' });
    expect(result.current.location.state).toEqual(first);
  });
});
