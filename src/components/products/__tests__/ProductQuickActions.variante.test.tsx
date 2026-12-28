import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProductQuickActions } from '../ProductQuickActions';

const calculator = vi.hoisted(() => vi.fn(() => null));
vi.mock('@/components/products/InlinePriceCalculator', () => ({
  InlinePriceCalculator: calculator,
}));
vi.mock('@/components/products/ShareActions', () => ({ ShareActions: () => null }));
vi.mock('@/components/products/ProductCustomizationOptions', () => ({
  ProductCustomizationOptions: () => null,
}));
vi.mock('@/components/products/ProductPersonalizationRules', () => ({
  ProductPersonalizationRules: () => null,
}));

describe('faixas de preço no atalho', () => {
  it('usam a variação escolhida', () => {
    render(
      <MemoryRouter>
        <ProductQuickActions
          productId="p1"
          productName="Caneca"
          basePrice={10}
          minQuantity={1}
          selectedVariant={{ variantId: 'v-azul' }}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /pre[çc]o|faixa|quantidade/i }));

    expect(calculator).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: 'v-azul' }),
      expect.anything(),
    );
  });
});
