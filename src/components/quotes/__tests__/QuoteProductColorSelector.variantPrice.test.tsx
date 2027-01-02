import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuoteProductColorSelector } from '../QuoteProductColorSelector';

const useExternalVariantStock = vi.fn();
const useVariantSalePrices = vi.fn();
const useProductCustomizationOptions = vi.fn();

vi.mock('@/hooks/products/useProductCustomizationOptions', () => ({
  useProductCustomizationOptions: (...a: unknown[]) => useProductCustomizationOptions(...a),
}));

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
    useProductCustomizationOptions.mockReturnValue({ data: undefined });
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

  describe('E575 - sublimacao so em peca branca', () => {
    const opcoesComSublimacao = {
      locations: [
        {
          location_code: 'FRENTE',
          location_name: 'Frente',
          options: [
            {
              technique_id: 't-sub',
              tecnica_nome: 'Sublimação',
              grupo_tecnica: 'SUBLIMACAO',
              codigo_tabela: 'SUBL-01',
            },
          ],
        },
      ],
    };

    beforeEach(() => {
      useProductCustomizationOptions.mockReturnValue({ data: opcoesComSublimacao });
    });

    // A recusa da sublimacao acontece na escolha da gravacao
    // (QuoteProductCustomization.sublimacao.test.tsx): aqui a cor colorida entra sem gravacao.
    it('cor nao branca mostra o aviso e segue vendavel para outra gravacao', () => {
      const onSelect = vi.fn();
      const azul = variant({ id: 'v-azul', color_name: 'Azul' });
      useExternalVariantStock.mockReturnValue({ data: [azul], isLoading: false });
      render(<QuoteProductColorSelector product={product} onSelect={onSelect} onBack={vi.fn()} />);
      expect(screen.getByTestId('sublimacao-aviso-peca-branca')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('color-variant-tile'));
      expect(onSelect).toHaveBeenCalledWith(azul);
    });

    it('permite variante branca', () => {
      const onSelect = vi.fn();
      const branca = variant({ id: 'v-branca', color_name: 'Branco' });
      useExternalVariantStock.mockReturnValue({ data: [branca], isLoading: false });
      render(<QuoteProductColorSelector product={product} onSelect={onSelect} onBack={vi.fn()} />);
      const tile = screen.getByTestId('color-variant-tile');
      expect(tile).not.toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(tile);
      expect(onSelect).toHaveBeenCalledWith(branca);
    });

    it('sem tecnica de sublimacao nao bloqueia cor', () => {
      useProductCustomizationOptions.mockReturnValue({ data: undefined });
      const onSelect = vi.fn();
      const azul = variant({ color_name: 'Azul' });
      useExternalVariantStock.mockReturnValue({ data: [azul], isLoading: false });
      render(<QuoteProductColorSelector product={product} onSelect={onSelect} onBack={vi.fn()} />);
      expect(screen.queryByTestId('sublimacao-aviso-peca-branca')).toBeNull();
      fireEvent.click(screen.getByTestId('color-variant-tile'));
      expect(onSelect).toHaveBeenCalledWith(azul);
    });
  });
});

describe('QuoteProductColorSelector — aviso de estoque acabando (E746)', () => {
  it('avisa com o mesmo limite do catálogo: 9 avisa, 10 não', () => {
    useExternalVariantStock.mockReturnValue({
      data: [
        variant({ id: 'v1', color_name: 'Azul', stock_quantity: 9 }),
        variant({ id: 'v2', color_name: 'Preto', stock_quantity: 10 }),
      ],
      isLoading: false,
    });
    useVariantSalePrices.mockReturnValue({ prices: {} });
    useProductCustomizationOptions.mockReturnValue({ data: undefined });

    render(<QuoteProductColorSelector product={product} onSelect={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByText('9 un').className).toContain('text-warning');
    expect(screen.getByText('10 un').className).toContain('text-success');
  });
});
