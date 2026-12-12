import { describe, expect, it } from 'vitest';
import { areaFaceLabel, deriveAreaFace } from '../area-face';

describe('deriveAreaFace', () => {
  it('deriva verso a partir do código real do catálogo', () => {
    expect(deriveAreaFace('VERSO', null)).toBe('back');
    expect(deriveAreaFace('LADO-B', 'Lado B')).toBe('back');
    expect(deriveAreaFace('COSTAS', 'Costas')).toBe('back');
    expect(deriveAreaFace('LAMINA-LADO-B-VERSO', 'Lâmina (Lado B - Verso)')).toBe('back');
  });

  it('deriva frente a partir do código real do catálogo', () => {
    expect(deriveAreaFace('FRENTE', null)).toBe('front');
    expect(deriveAreaFace('LADO-A', 'Lado A')).toBe('front');
    expect(deriveAreaFace('LAMINA-LADO-A-FRENTE', 'Lâmina (Lado A - Frente)')).toBe('front');
  });

  it('derive a face pelo nome quando o código não traz a informação', () => {
    expect(deriveAreaFace('AREA-1', 'Parte de trás')).toBe('back');
    expect(deriveAreaFace('AREA-2', 'Frente do produto')).toBe('front');
  });

  it('não inventa face para áreas que não são frente nem verso', () => {
    expect(deriveAreaFace('CIRCULAR', 'Circular')).toBeNull();
    expect(deriveAreaFace('GOMO-8', 'Gomo 8')).toBeNull();
    expect(deriveAreaFace('MANGA-E', 'Manga Esquerda')).toBeNull();
    expect(deriveAreaFace(null, null)).toBeNull();
  });

  it('prioriza verso quando o nome cita as duas faces', () => {
    expect(deriveAreaFace('LAMINA-LADO-B-VERSO', 'Lâmina Lado A - Frente')).toBe('back');
  });

  it('rotula a face para exibição', () => {
    expect(areaFaceLabel('front')).toBe('Frente');
    expect(areaFaceLabel('back')).toBe('Verso');
    expect(areaFaceLabel(null)).toBeNull();
  });
});
