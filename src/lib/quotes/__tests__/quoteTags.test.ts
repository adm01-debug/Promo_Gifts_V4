import { describe, it, expect } from 'vitest';
import { etiquetasEmUso, gravarEtiquetas, lerEtiquetas, normalizarEtiquetas } from '../quoteTags';

describe('etiquetas de orçamento', () => {
  it('lê a lista e o objeto do montador de kit', () => {
    expect(lerEtiquetas(['urgente', '', 3])).toEqual(['urgente']);
    expect(lerEtiquetas({ source: 'kit-builder', etiquetas: ['vip'] })).toEqual(['vip']);
    expect(lerEtiquetas({ source: 'kit-builder' })).toEqual([]);
    expect(lerEtiquetas(null)).toEqual([]);
  });

  it('grava sem perder os metadados do kit', () => {
    expect(gravarEtiquetas({ source: 'kit-builder' }, ['vip'])).toEqual({
      source: 'kit-builder',
      etiquetas: ['vip'],
    });
    expect(gravarEtiquetas([], ['vip'])).toEqual(['vip']);
  });

  it('apara, limita e não repete', () => {
    expect(normalizarEtiquetas(['  Feira  SP ', 'feira sp', ''])).toEqual(['Feira SP']);
    expect(normalizarEtiquetas(['x'.repeat(50)])[0]).toHaveLength(30);
    expect(normalizarEtiquetas(Array.from({ length: 15 }, (_, i) => `e${i}`))).toHaveLength(10);
  });

  it('junta as etiquetas em uso, em ordem', () => {
    expect(etiquetasEmUso([{ tags: ['b', 'a'] }, { tags: ['a'] }, {}])).toEqual(['a', 'b']);
  });
});
