import { beforeEach, describe, expect, it } from 'vitest';
import { freeDraftHistory } from '../useAutoSaveQuote';

describe('freeDraftHistory', () => {
  beforeEach(() => localStorage.clear());

  it('libera só o histórico de versões; o rascunho de cada orçamento fica', () => {
    const draft = JSON.stringify({ savedAt: new Date().toISOString() });
    localStorage.setItem('quote_draft_a', draft);
    localStorage.setItem('quote_draft_b', draft);
    localStorage.setItem('quote_draft_b_v1766600000000', draft);
    localStorage.setItem('outra_chave_v1', 'x');

    freeDraftHistory('quote_draft_a');

    expect(Object.keys(localStorage).sort()).toEqual([
      'outra_chave_v1',
      'quote_draft_a',
      'quote_draft_b',
    ]);
  });
});
