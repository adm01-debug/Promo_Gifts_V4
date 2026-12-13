/**
 * Kit Maker — fluxo caixa-primeiro (auditoria 2026-11-28, testes-qa-e2e linha 11).
 *
 * `WizardSteps` monta a trilha visual na ordem do `flow`:
 * `flow === 'items-first' ? [STEPS[1], STEPS[0], STEPS[2], STEPS[3]] : STEPS`
 * (WizardSteps.tsx:52). A regra de avanço vive em outro arquivo
 * (`wizard-navigation.getWizardSteps`, coberto em `__tests__/wizard-navigation.test.ts`);
 * aqui se protege o que o vendedor vê e clica.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { WizardSteps } from '../WizardSteps';

function stepIds(): string[] {
  return screen
    .getAllByTestId(/^wizard-step-/)
    .map((el) => el.getAttribute('data-testid')!.replace('wizard-step-', ''));
}

describe('WizardSteps — ordem por fluxo', () => {
  it('caixa-primeiro começa pela caixa', () => {
    render(<WizardSteps currentStep="box" completedSteps={[]} flow="box-first" />);
    expect(stepIds()).toEqual(['box', 'items', 'personalization', 'summary']);
  });

  it('itens-primeiro começa pelos itens e mantém os quatro passos', () => {
    render(<WizardSteps currentStep="items" completedSteps={[]} flow="items-first" />);
    expect(stepIds()).toEqual(['items', 'box', 'personalization', 'summary']);
  });

  it('só o passo atual recebe aria-current="step"', () => {
    render(<WizardSteps currentStep="box" completedSteps={[]} flow="box-first" />);
    const current = screen
      .getAllByTestId(/^wizard-step-/)
      .filter((el) => el.getAttribute('aria-current') === 'step');
    expect(current).toHaveLength(1);
    expect(current[0]).toBe(screen.getByTestId('wizard-step-box'));
  });

  it('só o passo concluído e o atual são clicáveis; o futuro não', () => {
    // `isClickable = isCompleted || isActive` (WizardSteps.tsx:81) ? a trilha
    // não é o "próximo passo": para avançar existe o botão do wizard.
    render(<WizardSteps currentStep="items" completedSteps={['box']} flow="box-first" />);
    expect(screen.getByTestId('wizard-step-box')).toBeEnabled();
    expect(screen.getByTestId('wizard-step-items')).toBeEnabled();
    expect(screen.getByTestId('wizard-step-personalization')).toBeDisabled();
    expect(screen.getByTestId('wizard-step-summary')).toBeDisabled();
  });

  it('clicar num passo navegável propaga o id do passo', () => {
    const onStepClick = vi.fn();
    render(
      <WizardSteps
        currentStep="items"
        completedSteps={['box']}
        flow="box-first"
        onStepClick={onStepClick}
      />,
    );
    screen.getByTestId('wizard-step-box').click();
    expect(onStepClick).toHaveBeenCalledWith('box');
  });
});