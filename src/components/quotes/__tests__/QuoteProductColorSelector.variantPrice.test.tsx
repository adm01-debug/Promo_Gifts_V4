import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuoteProductColorSelector } from '../QuoteProductColorSelector';

const useExternalVariantStock = vi.fn();
const useVariantSalePrices = vi.fn();

vi.mock('@/hooks/products', () => ({
  useExternalVariantStock: (...a: unknown[]) => useExternalVariantStock(...a),
  useVariantSalePrices: (...a: unknown[]) => useVariantSalePrices(...a),
}));

vi.mock('@/utils/image-utils', async (orig) => {
  const actual = await (orig as () => Promise<Record<string, unknown>>)();
  return { ...actual, getCdnUrl: (u: string) => u };
});

function variant(over: Record<string, unknown> = {}) {
  return {
    id: 'v1',
    product_id: 'p1',
    sku: 'SKU-1',
    color_name: 'Azul',
    color_hex: '#00F',
    color_code: null,
    size_code: null,
    stock_quantity: 250,
    selected_thumbnail: null,
    ...over,
  };
}

const product = { id: 'p1', name: 'Caneca', sku: 'SKU-1', price: 10, images: [] };

describe('QuoteProductColorSelector — preço por variante', () => {
  beforeEach(() => {
    useVariantSalePrices.mockReturnValue({ prices: {}, isLoading: false, isError: false });
  });

  it('mostra o preço da variante quando a base publica tem faixa', () => {
    useExternalVariantStock.mockReturnValue({ data: [variant()], isLoading: false });
    useVariantSalePrices.mockReturnValue({
      prices: {
        v1: { minSalePrice: 8.5, baseSalePrice: 9.9, baseMinQty: 50, tiers: [] },
      },
      isLoading: false,
      isError: false,
    });
    render(<QuoteProductColorSelector product={product} onSelect={vi.fn()} onBack={vi.fn()} />);
    const el = screen.getByTestId('quote-variant-price');
    expect(el).toHaveTextContent('a partir de 50 un');
    expect(el.textContent).toMatch(/9,90/);
  });

  it('nao mostra preco quando a variante esta fora da base publica', () => {
    useExternalVariantStock.mockReturnValue({ data: [variant()], isLoading: false });
    render(<QuoteProductColorSelector product={product} onSelect={vi.fn()} onBack={vi.fn()} />);
    expect(screen.queryByTestId('quote-variant-price')).toBeNull();
  });

  it('variante unica sem cor vira "Cor unica"', () => {
    useExternalVariantStock.mockReturnValue({
      data: [variant({ color_name: null })],
      isLoading: false,
    });
    render(<QuoteProductColorSelector product={product} onSelect={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText('Cor única')).toBeInTheDocument();
    expect(screen.queryByText('Sem nome')).toBeNull();
  });

  it('com mais de uma variante, sem cor continua "Sem nome"', () => {
    useExternalVariantStock.mockReturnValue({
      data: [variant({ color_name: null }), variant({ id: 'v2', color_name: 'Verde' })],
      isLoading: false,
    });
    render(<QuoteProductColorSelector product={product} onSelect={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText('Sem nome')).toBeInTheDocument();
    expect(screen.queryByText('Cor única')).toBeNull();
  });
});