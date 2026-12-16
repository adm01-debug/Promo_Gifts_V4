import { describe, it, expect } from 'vitest';
import {
  LOCATION_PHOTO_RULES,
  matchSupplierPosition,
  pickLocationPhoto,
} from '../printLocationPhotoRules';
import type { SupplierPrintPosition } from '@/hooks/products/useProductPrintPositions';

const pos = (
  id: string,
  componente: string,
  local: string,
  arquivo: string,
): SupplierPrintPosition => ({
  id,
  rotulo: `${componente} - ${local}`,
  componente,
  local,
  areaLabel: null,
  tecnicas: [{ nome: 'Laser', maxCores: null }],
  arquivosArea: [arquivo],
});
const foto = (filename: string) => ({ filename, url: `https://cdn/${filename}` });

describe('matchSupplierPosition', () => {
  const bolsa = [
    pos('a', 'Bolsa', 'Frente', '92717_1_1_1.png'),
    pos('b', 'Bolsa', 'Verso', '92717_1_2_1.png'),
  ];

  it('Frente → Lado A e Verso → Lado B', () => {
    expect(matchSupplierPosition('LADO-A', bolsa)?.id).toBe('a');
    expect(matchSupplierPosition('LADO-B', bolsa)?.id).toBe('b');
  });

  it('Corpo vale para Lado A, 360° e Circular; Corpo 2 para Lado B', () => {
    const caneta = [
      pos('c1', 'Esferográfica', 'Corpo', '1_1_1_1.png'),
      pos('c2', 'Esferográfica', 'Corpo 2', '1_1_2_1.png'),
    ];
    expect(matchSupplierPosition('LADO-A', caneta)?.id).toBe('c1');
    expect(matchSupplierPosition('360', caneta)?.id).toBe('c1');
    expect(matchSupplierPosition('CIRCULAR', caneta)?.id).toBe('c1');
    expect(matchSupplierPosition('LADO-B', caneta)?.id).toBe('c2');
  });

  it('posição repetida (tamanhos diferentes) é o mesmo local: usa a primeira', () => {
    const rep = [
      pos('p1', 'Garrafa', 'Corpo', '9_1_1_1.png'),
      pos('p2', 'Garrafa', 'Corpo', '9_1_1_2.png'),
    ];
    expect(matchSupplierPosition('360', rep)?.id).toBe('p1');
  });

  it('com dúvida (dois componentes servem à regra) não escolhe', () => {
    const kit = [
      pos('k1', 'Bolsa', 'Frente', '5_1_1_1.png'),
      pos('k2', 'Esferográfica', 'Corpo', '5_2_1_1.png'),
    ];
    expect(matchSupplierPosition('LADO-A', kit)).toBeNull();
  });

  it('acento, caixa e espaços não atrapalham; têxtil, clipe, gomo e placa', () => {
    const p = [
      pos('t1', 'T-shirt', 'Peito', '3_1_1_1.png'),
      pos('t2', 'T-shirt', 'Verso Superior', '3_1_2_1.png'),
      pos('g2', 'Guarda-chuva', ' GOMO  2 ', '3_2_2_1.png'),
      pos('cl', 'Esferográfica', 'Clipe', '3_3_1_1.png'),
      pos('pl', 'Mochila', 'Placa', '3_4_1_1.png'),
    ];
    expect(matchSupplierPosition('FRENTE', p)?.id).toBe('t1');
    expect(matchSupplierPosition('costas', p)?.id).toBe('t2');
    expect(matchSupplierPosition('GOMO-2', p)?.id).toBe('g2');
    expect(matchSupplierPosition('CLIP', p)?.id).toBe('cl');
    expect(matchSupplierPosition('PLAQUINHA', p)?.id).toBe('pl');
  });

  it('sem regra (gomo 5 a 8, manga, lâmina) ou sem posição: null', () => {
    for (const c of [
      'GOMO-5',
      'GOMO-8',
      'MANGA-D',
      'MANGA-E',
      'LAMINA-LADO-A-FRENTE',
      'OUTRO',
      '',
    ]) {
      expect(LOCATION_PHOTO_RULES[c]).toBeUndefined();
      expect(matchSupplierPosition(c, bolsa)).toBeNull();
    }
    expect(matchSupplierPosition('CLIP', bolsa)).toBeNull();
  });
});

describe('pickLocationPhoto', () => {
  const positions = [pos('a', 'Bolsa', 'Frente', '92717_1_1_1.png')];
  const photos = [foto('92717_103_1_1_1.png'), foto('92717_112_1_1_1.png')];

  it('devolve a foto do local interno na cor escolhida', () => {
    expect(pickLocationPhoto('LADO-A', positions, photos, '112')).toEqual({
      url: 'https://cdn/92717_112_1_1_1.png',
      corExata: true,
    });
  });

  it('sem regra, sem posição ou sem foto: null', () => {
    expect(pickLocationPhoto('MANGA-D', positions, photos, '112')).toBeNull();
    expect(pickLocationPhoto('LADO-B', positions, photos, '112')).toBeNull();
    expect(pickLocationPhoto('LADO-A', positions, [], '112')).toBeNull();
  });
});
