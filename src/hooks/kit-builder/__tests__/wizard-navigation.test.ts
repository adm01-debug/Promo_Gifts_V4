/**
 * Ordem dos passos e navegação do Kit Builder (fluxo caixa-primeiro x itens-primeiro).
 *
 * `wizard-navigation.ts` não tinha teste nenhum: `getWizardSteps` reordena o
 * wizard inteiro a partir do `flow` e `canGoToStep`/`canAdvanceFromStep` são a
 * única trava entre o vendedor e o passo seguinte. Se a ordem invertida
 * quebrasse, o percurso "Começar pela caixa" (KitMakerLanding) levava a um
 * passo errado sem nenhum teste vermelho.
 */
import { describe, expect, it } from 'vitest';
import {
  canAdvanceFromStep,
  canGoToStep,
  getStepBlockReason,
  getWizardSteps,
  type StepAdvanceContext,
} from '../wizard-navigation';

const ALL_STEPS = ['box', 'items', 'personalization', 'summary'] as const;

function context(overrides: Partial<StepAdvanceContext> = {}): StepAdvanceContext {
  return {
    hasBox: false,
    selectedItemsCount: 0,
    volumeUsagePercent: 0,
    hasIncompatibleItem: false,
    hasPersonalizationIssue: false,
    hasNonPersonalizationIssue: false,
    ...overrides,
  };
}

describe('getWizardSteps', () => {
  it('caixa-primeiro começa pela caixa', () => {
    expect(getWizardSteps('box-first')).toEqual([...ALL_STEPS]);
  });

  it('itens-primeiro troca só os dois primeiros passos, sem perder nenhum', () => {
    expect(getWizardSteps('items-first')).toEqual(['items', 'box', 'personalization', 'summary']);
    expect([...getWizardSteps('items-first')].sort()).toEqual([...ALL_STEPS].sort());
  });
});

describe('canGoToStep', () => {
  it('passo atual e passos concluídos são sempre navegáveis', () => {
    expect(canGoToStep('items', 'items', [], 'box-first')).toBe(true);
    expect(canGoToStep('box', 'items', ['box'], 'box-first')).toBe(true);
  });

  it('voltar a um passo anterior é permitido, avançar para um futuro não', () => {
    expect(canGoToStep('box', 'items', [], 'box-first')).toBe(true);
    expect(canGoToStep('summary', 'items', [], 'box-first')).toBe(false);
  });

  it('a noção de anterior respeita a ordem do fluxo escolhido', () => {
    // itens-primeiro: 'items' vem antes de 'box'.
    expect(canGoToStep('items', 'box', [], 'items-first')).toBe(true);
    expect(canGoToStep('box', 'items', [], 'items-first')).toBe(false);
  });
});

describe('canAdvanceFromStep', () => {
  it('caixa só avança quando há caixa escolhida', () => {
    expect(canAdvanceFromStep('box', context({ hasBox: false }))).toBe(false);
    expect(canAdvanceFromStep('box', context({ hasBox: true }))).toBe(true);
  });

  it('itens exigem pelo menos um item', () => {
    expect(canAdvanceFromStep('items', context({ selectedItemsCount: 0 }))).toBe(false);
    expect(canAdvanceFromStep('items', context({ selectedItemsCount: 2 }))).toBe(true);
  });

  it('itens com caixa escolhida também exigem volume e compatibilidade', () => {
    expect(
      canAdvanceFromStep(
        'items',
        context({ selectedItemsCount: 2, hasBox: true, volumeUsagePercent: 101 }),
      ),
    ).toBe(false);
    expect(
      canAdvanceFromStep(
        'items',
        context({ selectedItemsCount: 2, hasBox: true, hasIncompatibleItem: true }),
      ),
    ).toBe(false);
    expect(
      canAdvanceFromStep(
        'items',
        context({ selectedItemsCount: 2, hasBox: true, volumeUsagePercent: 100 }),
      ),
    ).toBe(true);
  });

  it('personalização só trava por pendência da própria personalização', () => {
    expect(
      canAdvanceFromStep('personalization', context({ hasNonPersonalizationIssue: true })),
    ).toBe(true);
    expect(canAdvanceFromStep('personalization', context({ hasPersonalizationIssue: true }))).toBe(
      false,
    );
  });

  it('resumo trava por qualquer pendência', () => {
    expect(canAdvanceFromStep('summary', context())).toBe(true);
    expect(canAdvanceFromStep('summary', context({ hasPersonalizationIssue: true }))).toBe(false);
    expect(canAdvanceFromStep('summary', context({ hasNonPersonalizationIssue: true }))).toBe(
      false,
    );
  });
});

describe('getStepBlockReason — motivo do "Continuar" desabilitado', () => {
  const kit = { items: [], validationIssues: [], volumeUsagePercent: 0 };

  it('diz o que falta em cada passo', () => {
    expect(getStepBlockReason('box', kit)).toBe('Escolha uma caixa para continuar.');
    expect(getStepBlockReason('items', kit)).toContain('pelo menos um item');
  });

  it('usa a mensagem da pendência de personalização', () => {
    const reason = getStepBlockReason('personalization', {
      ...kit,
      validationIssues: [
        {
          code: 'box_dimensions_unknown',
          category: 'personalizacao',
          message: 'Informe a técnica da caneca.',
          target: 'personalization',
        },
      ],
    });
    expect(reason).toBe('Informe a técnica da caneca.');
  });
});
