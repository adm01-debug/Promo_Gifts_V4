import { describe, it, expect } from 'vitest';
import { buildTecnicaRecomendadaParams } from '../tecnicaRecomendadaParams';

const base = { nCores: 1, complexidade: 'simples' as const, quantity: 100 };

describe('buildTecnicaRecomendadaParams', () => {
  it('mapeia categoria e material para o vocabulário da função', () => {
    const p = buildTecnicaRecomendadaParams({
      ...base,
      productName: 'Caneta Metálica Premium',
      categoryName: 'Canetas',
    });
    expect(p.p_categoria).toBe('caneta');
    expect(p.p_material).toBe('metal');
  });

  it('ignora acentos e prioriza sacochila sobre mochila', () => {
    const p = buildTecnicaRecomendadaParams({
      ...base,
      productName: 'Sacochila Poliéster',
      categoryName: 'Mochilas e Sacochilas',
    });
    expect(p.p_categoria).toBe('sacochila');
    expect(p.p_material).toBe('poliester');
  });

  it('categoria/material desconhecidos omitem o argumento (NULL no banco)', () => {
    const p = buildTecnicaRecomendadaParams({
      ...base,
      productName: 'Kit Churrasco',
      categoryName: 'Cozinha',
    });
    expect('p_categoria' in p).toBe(false);
    expect('p_material' in p).toBe(false);
  });

  it('saneia cores e quantidade e repassa a complexidade', () => {
    const p = buildTecnicaRecomendadaParams({
      productName: null,
      categoryName: null,
      nCores: 0,
      complexidade: 'complexa',
      quantity: -5,
    });
    expect(p).toEqual({ p_n_cores: 1, p_complexidade_arte: 'complexa', p_qty: 1 });
  });
});
