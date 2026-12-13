import { describe, expect, it } from 'vitest';
import { larguraEtapa, parseFunilProdutos } from '../funil-produtos';

describe('larguraEtapa', () => {
  it('proporção do Bronze, limitada a 0-100 e 0 com Bronze vazio', () => {
    expect(larguraEtapa(50, 200)).toBe(25);
    expect(larguraEtapa(300, 200)).toBe(100);
    expect(larguraEtapa(5, 0)).toBe(0);
  });
});

describe('parseFunilProdutos', () => {
  it('descarta estágio sem chave e trata número inválido como 0', () => {
    const funil = parseFunilProdutos({
      fornecedores: [
        {
          codigo: 'ASIA',
          etapas: [
            { rotulo: 'sem chave', total: 1 },
            { chave: 'bronze', total: 'x' },
          ],
        },
      ],
    });
    expect(funil.fornecedores[0].etapas).toEqual([
      { chave: 'bronze', rotulo: 'bronze', total: 0, referencia: 0, perda: 0 },
    ]);
  });
});
