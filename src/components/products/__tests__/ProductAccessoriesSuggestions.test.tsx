import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createElement } from 'react';

const mocks = vi.hoisted(() => ({ query: { data: undefined as unknown, isLoading: false } }));

vi.mock('@/hooks/products/useProductAccessories', () => ({
  useProductAccessories: () => mocks.query,
}));

const { ProductAccessoriesSuggestions } =
  await import('@/components/products/ProductAccessoriesSuggestions');

function renderIt() {
  return render(
    createElement(
      MemoryRouter,
      null,
      createElement(ProductAccessoriesSuggestions, { productId: 'p1' }),
    ),
  );
}

beforeEach(() => {
  mocks.query = { data: undefined, isLoading: false };
});

describe('ProductAccessoriesSuggestions', () => {
  it('mostra o rótulo da regra com link para o catálogo filtrado', () => {
    mocks.query.data = [
      {
        accessory_category_id: 'cat-1',
        accessory_category_name: 'Canetas',
        relationship_type: 'Embalagem',
        display_label: 'Escolha a embalagem (opcional)',
        is_required: false,
      },
    ];
    renderIt();
    expect(screen.getByRole('link', { name: 'Escolha a embalagem (opcional)' })).toHaveAttribute(
      'href',
      '/filtros?categories=cat-1',
    );
    expect(screen.queryByText('obrigatório')).not.toBeInTheDocument();
  });

  it('marca como obrigatório', () => {
    mocks.query.data = [
      {
        accessory_category_id: 'cat-2',
        accessory_category_name: 'Personalização',
        relationship_type: 'Placas',
        display_label: 'Plaquinha',
        is_required: true,
      },
    ];
    renderIt();
    expect(screen.getByText('obrigatório')).toBeInTheDocument();
  });

  it('some quando não há regra (lista vazia, erro silencioso ou sem dados)', () => {
    mocks.query.data = [];
    const { container, rerender } = renderIt();
    expect(container).toBeEmptyDOMElement();
    mocks.query.data = undefined;
    rerender(
      createElement(
        MemoryRouter,
        null,
        createElement(ProductAccessoriesSuggestions, { productId: 'p1' }),
      ),
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra esqueleto enquanto carrega', () => {
    mocks.query.isLoading = true;
    renderIt();
    expect(screen.getByTestId('accessories-loading')).toBeInTheDocument();
  });
});
