import { describe, it, expect, beforeEach, vi } from 'vitest';
import { adotarRascunhosDoUsuario } from '../draftOwner';

vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), log: vi.fn() },
}));

const BASE = 'quote_builder_autosave';

describe('rascunho de orçamento separado por pessoa', () => {
  beforeEach(() => localStorage.clear());

  it('outra pessoa no mesmo navegador não enxerga o rascunho, e ele volta para o dono', () => {
    adotarRascunhosDoUsuario('ana');
    localStorage.setItem(BASE, 'de-ana');
    localStorage.setItem(`${BASE}:aba2`, 'de-ana-2');
    localStorage.setItem('quote_draft_q1', 'edicao-de-ana');

    adotarRascunhosDoUsuario('beto');
    expect(localStorage.getItem(BASE)).toBeNull();
    expect(localStorage.getItem(`${BASE}:aba2`)).toBeNull();
    expect(localStorage.getItem('quote_draft_q1')).toBeNull();
    localStorage.setItem(BASE, 'de-beto');

    adotarRascunhosDoUsuario('ana');
    expect(localStorage.getItem(BASE)).toBe('de-ana');
    expect(localStorage.getItem(`${BASE}:aba2`)).toBe('de-ana-2');
    expect(localStorage.getItem('quote_draft_q1')).toBe('edicao-de-ana');

    adotarRascunhosDoUsuario('beto');
    expect(localStorage.getItem(BASE)).toBe('de-beto');
  });

  it('rascunho anterior à separação fica com quem entrar primeiro', () => {
    localStorage.setItem(BASE, 'legado');

    adotarRascunhosDoUsuario('ana');

    expect(localStorage.getItem(BASE)).toBe('legado');
  });

  it('não mexe no que não é rascunho', () => {
    adotarRascunhosDoUsuario('ana');
    localStorage.setItem('tema', 'escuro');

    adotarRascunhosDoUsuario('beto');

    expect(localStorage.getItem('tema')).toBe('escuro');
  });
});
