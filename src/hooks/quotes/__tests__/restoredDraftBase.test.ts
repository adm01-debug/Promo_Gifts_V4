import { describe, expect, it, beforeEach } from 'vitest';
import {
  chaveDoRascunho,
  esquecerBaseRestaurada,
  mesclarComBaseRestaurada,
  registrarBaseRestaurada,
} from '../restoredDraftBase';

const KEY = 'k1';

describe('restoredDraftBase', () => {
  beforeEach(() => {
    esquecerBaseRestaurada(KEY);
  });

  it('sem base registrada devolve os dados da tela intactos', () => {
    const atual = { validity_days: '7', items: [1] };
    expect(mesclarComBaseRestaurada(KEY, atual)).toBe(atual);
  });

  it('a tela manda no que ela modela e o resto da base sobrevive', () => {
    registrarBaseRestaurada(KEY, { validity_days: '30', delivery_mode: 'cif', client_notes: 'x' });
    const merged = mesclarComBaseRestaurada(KEY, { validity_days: '7' }) as Record<string, unknown>;
    expect(merged).toEqual({ validity_days: '7', delivery_mode: 'cif', client_notes: 'x' });
  });

  it('esquecer a base volta ao comportamento sem mescla', () => {
    registrarBaseRestaurada(KEY, { a: 1 });
    esquecerBaseRestaurada(KEY);
    const atual = { b: 2 };
    expect(mesclarComBaseRestaurada(KEY, atual)).toBe(atual);
  });

  it('base que nao e objeto simples e ignorada', () => {
    registrarBaseRestaurada(KEY, [1, 2]);
    registrarBaseRestaurada(KEY, null);
    const atual = { b: 2 };
    expect(mesclarComBaseRestaurada(KEY, atual)).toBe(atual);
  });

  it('chave sem id de orcamento cai no fallback new', () => {
    expect(chaveDoRascunho()).toContain('new');
    expect(chaveDoRascunho('abc-123')).toContain('abc-123');
    expect(chaveDoRascunho()).not.toBe(chaveDoRascunho('abc-123'));
  });
});
