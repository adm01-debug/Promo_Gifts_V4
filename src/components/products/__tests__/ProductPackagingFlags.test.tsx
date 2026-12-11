import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';

const mocks = vi.hoisted(() => ({ query: { data: undefined as unknown, isLoading: false } }));

vi.mock('@/hooks/products/useProductPackagingFlags', () => ({
  useProductPackagingFlags: () => mocks.query,
}));

const { ProductPackagingFlags } = await import('@/components/products/ProductPackagingFlags');

function renderIt(onOpen = vi.fn()) {
  const r = render(createElement(ProductPackagingFlags, { productId: 'p1', onOpen }));
  return { ...r, onOpen };
}

beforeEach(() => {
  mocks.query = { data: undefined, isLoading: false };
});

describe('ProductPackagingFlags', () => {
  it('mostra um chip por flag verdadeira e abre o modal ao clicar', async () => {
    mocks.query.data = {
      has_included: true,
      has_optional: true,
      has_required: true,
      packaging_count: 3,
    };
    const user = userEvent.setup();
    const { onOpen } = renderIt();
    expect(screen.getByText('Embalagem inclusa')).toBeInTheDocument();
    expect(screen.getByText('Embalagem opcional')).toBeInTheDocument();
    expect(screen.getByText('Embalagem obrigatória')).toBeInTheDocument();
    await user.click(screen.getByText('Embalagem opcional'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('só renderiza a flag verdadeira', () => {
    mocks.query.data = {
      has_included: false,
      has_optional: true,
      has_required: false,
      packaging_count: 1,
    };
    renderIt();
    expect(screen.getAllByTestId('packaging-flag')).toHaveLength(1);
    expect(screen.queryByText('Embalagem inclusa')).not.toBeInTheDocument();
  });

  it('não renderiza nada sem flag, sem dados ou com erro', () => {
    mocks.query.data = {
      has_included: false,
      has_optional: false,
      has_required: false,
      packaging_count: 0,
    };
    const { container, rerender, onOpen } = renderIt();
    expect(container).toBeEmptyDOMElement();
    mocks.query.data = null;
    rerender(createElement(ProductPackagingFlags, { productId: 'p1', onOpen }));
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra esqueleto pequeno enquanto carrega', () => {
    mocks.query.isLoading = true;
    renderIt();
    expect(screen.getByTestId('packaging-flags-loading')).toBeInTheDocument();
  });
});
