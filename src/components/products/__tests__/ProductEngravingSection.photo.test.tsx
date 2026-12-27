import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const opcoes = vi.fn();
const posicoes = vi.fn();
const fotos = vi.fn();
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/hooks/products/useProductEngravingOptions', () => ({
  useProductEngravingOptions: (...a: unknown[]) => opcoes(...a),
}));
vi.mock('@/hooks/products/useProductPrintPositions', () => ({
  useProductPrintPositions: (...a: unknown[]) => posicoes(...a),
}));
vi.mock('@/hooks/products/usePrintPositionPhotos', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, usePrintPositionPhotos: (...a: unknown[]) => fotos(...a) };
});
vi.mock('../SupplierPrintPositions', () => ({ SupplierPrintPositions: () => null }));

import { ProductEngravingSection } from '../ProductEngravingSection';

const opt = {
  technique_id: 't1',
  tecnica_nome: 'Laser',
  codigo_tabela: 'LAS-01',
  max_cores: 1,
  efetiva_largura_max: 5,
  efetiva_altura_max: 2,
};
const local = (code: string, name: string, order: number) => ({
  location_code: code,
  location_name: name,
  location_order: order,
  options: [opt],
});
const posicao = (id: string, componente: string, loc: string, arquivo: string) => ({
  id,
  rotulo: `${componente} - ${loc}`,
  componente,
  local: loc,
  areaLabel: null,
  tecnicas: [{ nome: 'Laser', maxCores: null }],
  arquivosArea: [arquivo],
});
const props = { productId: 'p1', productName: 'Bolsa', productSku: '92717', productPrice: 10 };

describe('ProductEngravingSection — foto da área por local interno', () => {
  beforeEach(() => {
    opcoes.mockReturnValue({
      isLoading: false,
      data: [
        local('LADO-A', 'Lado A', 1),
        local('LADO-B', 'Lado B', 2),
        local('MANGA-D', 'Manga Direita', 3),
      ],
    });
    posicoes.mockReturnValue({
      data: [
        posicao('a', 'Bolsa', 'Frente', '92717_1_1_1.png'),
        posicao('b', 'Bolsa', 'Verso', '92717_1_2_1.png'),
      ],
    });
    fotos.mockReturnValue({
      data: {
        photos: [
          { filename: '92717_103_1_1_1.png', url: 'https://cdn/103-frente' },
          { filename: '92717_112_1_1_1.png', url: 'https://cdn/112-frente' },
          { filename: '92717_112_1_2_1.png', url: 'https://cdn/112-verso' },
        ],
        colorCodeByVariant: { 'v-112': '112' },
      },
    });
  });

  it('mostra a foto de cada local com regra, na cor escolhida, e nada onde não há regra', () => {
    render(<ProductEngravingSection {...props} selectedVariantId="v-112" />);
    expect(screen.getByRole('img', { name: 'Área de gravação — Lado A' })).toHaveAttribute(
      'src',
      'https://cdn/112-frente',
    );
    expect(screen.getByRole('img', { name: 'Área de gravação — Lado B' })).toHaveAttribute(
      'src',
      'https://cdn/112-verso',
    );
    expect(screen.queryByRole('img', { name: 'Área de gravação — Manga Direita' })).toBeNull();
  });

  it('sem posições do fornecedor, os locais aparecem sem foto', () => {
    posicoes.mockReturnValue({ data: [] });
    fotos.mockReturnValue({ data: undefined });
    render(<ProductEngravingSection {...props} />);
    expect(screen.getByText('Lado A')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(fotos).toHaveBeenLastCalledWith('p1', false);
  });
});
