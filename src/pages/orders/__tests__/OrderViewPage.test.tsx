import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const useOrderView = vi.fn();
vi.mock('@/hooks/orders/useOrderView', () => ({
  useOrderView: (...a: unknown[]) => useOrderView(...a),
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import OrderViewPage from '@/pages/orders/OrderViewPage';

const order = (o: Record<string, unknown> = {}) => ({
  id: 'o1',
  order_number: '1001',
  status: 'confirmed',
  fulfillment_status: 'pending',
  quote_id: 'q1',
  client_name: 'ACME',
  client_company: null,
  payment_terms: '30 dias',
  delivery_time: '10 dias',
  total: 220,
  subtotal: 220,
  shipping_cost: 0,
  tax_amount: 0,
  discount_amount: 0,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  items: [
    {
      id: 'i1',
      order_id: 'o1',
      product_id: 'p1',
      product_name: 'Caneca',
      product_sku: 'CAN-1',
      quantity: 2,
      unit_price: 100,
      discount_amount: 0,
      personalization_cost: 20,
      subtotal: 220,
      created_at: '2026-12-01T10:00:00Z',
    },
  ],
  computedItemsSubtotal: 220,
  expectedCheckoutTotal: 220,
  checkoutConsistent: true,
  ...o,
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/pedidos/o1']}>
      <Routes>
        <Route path="/pedidos/:id" element={<OrderViewPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => vi.clearAllMocks());

describe('OrderViewPage', () => {
  it('carregando', () => {
    useOrderView.mockReturnValue({ isLoading: true });
    renderPage();
    expect(screen.getByTestId('order-view-loading')).toBeInTheDocument();
  });

  it('pedido com itens e total', () => {
    useOrderView.mockReturnValue({ data: order(), isLoading: false, isError: false });
    renderPage();
    expect(screen.getByTestId('order-view-title')).toHaveTextContent('Pedido 1001');
    expect(screen.getByText('Caneca')).toBeInTheDocument();
    expect(screen.getByTestId('order-view-quote-link')).toBeInTheDocument();
    expect(screen.queryByTestId('order-view-inconsistent')).toBeNull();
  });

  it('total que não fecha com os itens é sinalizado', () => {
    useOrderView.mockReturnValue({
      data: order({ checkoutConsistent: false, expectedCheckoutTotal: 200 }),
      isLoading: false,
      isError: false,
    });
    renderPage();
    expect(screen.getByTestId('order-view-inconsistent')).toBeInTheDocument();
  });

  it('pedido sem itens', () => {
    useOrderView.mockReturnValue({ data: order({ items: [] }), isLoading: false, isError: false });
    renderPage();
    expect(screen.getByTestId('order-view-no-items')).toBeInTheDocument();
  });

  it('não encontrado', () => {
    useOrderView.mockReturnValue({ data: null, isLoading: false, isError: false });
    renderPage();
    expect(screen.getByText('Pedido não encontrado')).toBeInTheDocument();
  });

  it('erro com botão de tentar de novo', () => {
    useOrderView.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('falhou'),
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByText('Não foi possível carregar o pedido')).toBeInTheDocument();
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument();
  });
});
