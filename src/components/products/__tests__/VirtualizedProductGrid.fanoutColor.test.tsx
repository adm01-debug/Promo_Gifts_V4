/**
 * FAN-OUT DE COR — o card de um produto filtrado por cor precisa abrir o
 * detalhe NA cor daquele card.
 *
 * Regressão coberta: `VirtualizedProductGrid` montava o deep-link com
 * `product.colors[0].name`, ou seja, a primeira cor do produto — todos os
 * cards de cor do mesmo produto caíam no mesmo `?cor=`. A cor do card vem do
 * fan-out (`useColorFanout` → `_cardColorName`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render as rtlRender, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VirtualizedProductGrid } from '../VirtualizedProductGrid';
import type { Product } from '@/types/product-catalog';

vi.mock('../ProductCard', () => ({
  ProductCard: ({ product, onClick }: { product: Product; onClick?: () => void }) => (
    <button type="button" data-testid="card" onClick={onClick}>
      {product.name}
    </button>
  ),
}));

vi.mock('../ProductCardSkeleton', () => ({
  ProductCardSkeleton: () => null,
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 300,
        size: 300,
      })),
    getTotalSize: () => count * 300,
    measureElement: () => {},
  }),
}));

const render = (ui: Parameters<typeof rtlRender>[0]) =>
  rtlRender(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <TooltipProvider>{ui}</TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const productOf = (overrides: Partial<Product>): Product =>
  ({
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Caneca',
    price: 10,
    stock: 5,
    images: [],
    colors: [
      { name: 'AZUL', hex: '#0000ff' },
      { name: 'VERMELHO', hex: '#ff0000' },
    ],
    ...overrides,
  }) as Product;

describe('VirtualizedProductGrid — cor do card no fan-out', () => {
  let onProductClick: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onProductClick = vi.fn();
  });

  it('entrega a cor do próprio card, não a primeira cor do produto', async () => {
    // Card do fan-out: o produto tem AZUL como colors[0], mas este card é VERMELHO.
    const product = productOf({
      _cardColorId: 'color-vermelho',
      _cardColorName: 'VERMELHO',
    });

    render(<VirtualizedProductGrid products={[product]} onProductClick={onProductClick} />);

    await userEvent.click(screen.getByTestId('card'));

    expect(onProductClick).toHaveBeenCalledWith(product.id, 'VERMELHO');
  });

  it('card sem fan-out não define cor', async () => {
    const product = productOf({});

    render(<VirtualizedProductGrid products={[product]} onProductClick={onProductClick} />);

    await userEvent.click(screen.getByTestId('card'));

    expect(onProductClick).toHaveBeenCalledWith(product.id, undefined);
  });
});
