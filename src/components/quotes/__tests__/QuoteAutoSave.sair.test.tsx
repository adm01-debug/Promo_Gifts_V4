/**
 * Sair da tela sem salvar não apaga o rascunho de um orçamento existente.
 */
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { QuoteAutoSave } from '../QuoteAutoSave';

beforeEach(() => localStorage.clear());

describe('QuoteAutoSave — sair da tela', () => {
  it('mantém o rascunho e o histórico', () => {
    localStorage.setItem('quote_draft_q1', '{"data":{},"savedAt":"2026-12-01T00:00:00.000Z"}');
    localStorage.setItem('quote_draft_q1_v1', '{}');

    const { unmount } = render(<QuoteAutoSave quoteId="q1" data={{ notes: 'x' }} />);
    unmount();

    expect(localStorage.getItem('quote_draft_q1')).not.toBeNull();
    expect(localStorage.getItem('quote_draft_q1_v1')).not.toBeNull();
  });
});
