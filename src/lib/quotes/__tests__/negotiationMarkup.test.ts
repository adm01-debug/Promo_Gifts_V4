import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampNegotiationMarkup, MAX_NEGOTIATION_MARKUP_PERCENT } from '../negotiationMarkup';

describe('teto do acréscimo de negociação', () => {
  it('mantém o valor entre 0 e o teto', () => {
    expect(MAX_NEGOTIATION_MARKUP_PERCENT).toBe(50);
    expect(clampNegotiationMarkup(80)).toBe(50);
    expect(clampNegotiationMarkup(-5)).toBe(0);
    expect(clampNegotiationMarkup(undefined)).toBe(0);
    expect(clampNegotiationMarkup(12.5)).toBe(12.5);
  });

  it('não é repetido nos arquivos que aplicam o acréscimo', () => {
    for (const file of [
      'src/components/quotes/NegotiationMarkupCard.tsx',
      'src/components/quotes/useQuoteSummaryState.ts',
      'src/hooks/quotes/quoteHelpers.ts',
      'src/hooks/quotes/quoteMarkup.ts',
      'src/hooks/quotes/useQuoteBuilderState.ts',
      'src/logic/quotes/calculations.ts',
    ]) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(
        /MAX_MARKUP\b|MARKUP_MAX_PERCENT =|Math\.min\(50\b/,
      );
    }
  });
});
