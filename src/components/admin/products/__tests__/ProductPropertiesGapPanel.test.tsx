import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

const mockGap = vi.fn();
vi.mock('@/hooks/products/useProductsWithoutProperties', () => ({
  useProductsWithoutProperties: () => mockGap(),
}));

import { ProductPropertiesGapPanel, pctSemPropriedade } from '../ProductPropertiesGapPanel';

/** Números reais de `public.vw_products_with_properties` em 2026-12-07 (doufsxqlfjyuvxuezpln). */
const real = {
  summary: { total: 8481, semPropriedade: 1112, termicos: 446, premium: 327 },
  rows: [
    {
      id: '31845ce2-0d17-4acc-916c-50172f02ff95',
      sku: '11103-103',
      supplier_reference: '11103-103',
      name: '11103. Borracha branca em tpr',
    },
  ],
  truncada: true,
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

beforeEach(() => mockGap.mockReset());

describe('pctSemPropriedade', () => {
  it('arredonda em uma decimal', () => {
    expect(pctSemPropriedade(8481, 1112)).toBe(13.1);
  });

  it('não divide por zero', () => {
    expect(pctSemPropriedade(0, 0)).toBe(0);
  });
});

describe('ProductPropertiesGapPanel', () => {
  it('mostra o buraco com o total e a porcentagem', () => {
    mockGap.mockReturnValue(real);
    render(<ProductPropertiesGapPanel />);
    expect(screen.getByTestId('properties-gap-total')).toHaveTextContent(
      '1.112 de 8.481 sem propriedade (13.1%)',
    );
    expect(screen.getByText('11103. Borracha branca em tpr')).toBeInTheDocument();
    expect(screen.getByTestId('properties-gap-truncada')).toBeInTheDocument();
  });

  it('avisa quando nenhum produto está sem propriedade', () => {
    mockGap.mockReturnValue({
      summary: { total: 8481, semPropriedade: 0, termicos: 446, premium: 327 },
      rows: [],
      truncada: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ProductPropertiesGapPanel />);
    expect(screen.getByTestId('properties-gap-empty')).toBeInTheDocument();
  });

  it('mostra erro com botão de nova tentativa', () => {
    mockGap.mockReturnValue({
      summary: null,
      rows: [],
      truncada: false,
      isLoading: false,
      error: new Error('permission denied for view vw_products_with_properties'),
      refetch: vi.fn(),
    });
    render(<ProductPropertiesGapPanel />);
    expect(screen.getByTestId('properties-gap-retry')).toBeInTheDocument();
  });
});
