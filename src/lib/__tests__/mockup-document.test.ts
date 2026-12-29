import { describe, it, expect } from 'vitest';
import { mockupDocumentIdentity, rememberMockupRecord } from '@/lib/mockup-document';

describe('identidade da ficha de aprovação', () => {
  it('usa o dia de criação do registro em São Paulo, não o relógio de agora', () => {
    // 02:00 UTC de 6 de março ainda é 5 de março em São Paulo.
    rememberMockupRecord('url-a', {
      id: 'f3a1b2c4-0000-4000-8000-000000000000',
      created_at: '2026-03-06T02:00:00Z',
    });

    expect(mockupDocumentIdentity('url-a', new Date('2026-12-27T12:00:00Z'))).toEqual({
      documentNumber: 'MK-20260305-F3A1B2C4',
      date: '05/03/2026',
    });
  });

  it('sem registro gravado, sai com a data de hoje e número provisório', () => {
    expect(mockupDocumentIdentity('url-sem-registro', new Date('2026-12-27T12:00:00Z'))).toEqual({
      documentNumber: 'MK-20261227-PROVISORIO',
      date: '27/12/2026',
    });
  });

  it('devolve o id mesmo quando a linha vem sem data', () => {
    expect(rememberMockupRecord('url-b', { id: 'rec-b' })).toBe('rec-b');
    expect(rememberMockupRecord('url-c', null)).toBeNull();
  });
});
