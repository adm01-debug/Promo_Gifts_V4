import { describe, expect, it } from 'vitest';
import { firstPendingQuoteStep } from '../useQuoteBuilderState.helpers';
import type { QuoteBuilderStep } from '@/components/quotes/QuoteBuilderStepper';

const done = (...steps: QuoteBuilderStep[]) => steps;

describe('firstPendingQuoteStep', () => {
  it('sem nada preenchido, fica em Cliente', () => {
    expect(firstPendingQuoteStep(done())).toBe('client');
  });

  it('cliente preenchido abre em Condições', () => {
    expect(firstPendingQuoteStep(done('client'))).toBe('conditions');
  });

  it('cliente e condições preenchidos abrem em Itens', () => {
    expect(firstPendingQuoteStep(done('client', 'conditions'))).toBe('items');
  });

  it('sem personalização, pula direto para Revisão', () => {
    expect(firstPendingQuoteStep(done('client', 'conditions', 'items'))).toBe('review');
  });

  it('com personalização, para em Personalização', () => {
    expect(
      firstPendingQuoteStep(done('client', 'conditions', 'items'), { hasPersonalization: true }),
    ).toBe('personalization');
  });

  it('orçamento completo abre em Revisão', () => {
    expect(
      firstPendingQuoteStep(done('client', 'conditions', 'items', 'personalization', 'review')),
    ).toBe('review');
  });
});
