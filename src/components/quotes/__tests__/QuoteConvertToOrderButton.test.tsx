import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mutateAsync = vi.fn();
const orderLink = vi.fn();
const auth = { user: { id: 'u1' }, isSupervisorOrAbove: false };

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/quotes/useQuoteLifecycle', () => ({
  canConvertQuote: (i: {
    status: string;
    userId?: string;
    sellerId?: string;
    isCoordOrAbove: boolean;
  }) => i.status === 'approved' && (i.isCoordOrAbove || i.userId === i.sellerId),
  useQuoteOrderLink: () => orderLink(),
  useConvertQuoteToOrder: () => ({ mutateAsync, isPending: false }),
}));

import { QuoteConvertToOrderButton } from '@/components/quotes/QuoteConvertToOrderButton';

const quote = (o: Record<string, unknown> = {}) => ({
  id: 'q1',
  status: 'approved',
  seller_id: 'u1',
  total: 100,
  client_name: 'ACME',
  items: [{}, {}],
  ...o,
});

const renderBtn = (q: ReturnType<typeof quote>) =>
  render(
    <MemoryRouter>
      <QuoteConvertToOrderButton quote={q} />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  orderLink.mockReturnValue({ data: null });
  auth.isSupervisorOrAbove = false;
});

describe('QuoteConvertToOrderButton', () => {
  // Decisão do dono (13/12/2026): o pedido nasce no Promo Champions. No lugar
  // do botão "Converter em pedido" fica o aviso; nada chama a conversão.
  it('aprovado + vendedor responsável: mostra o aviso do Champions, sem botão', () => {
    renderBtn(quote());
    expect(screen.getByTestId('quote-champions-ownership-notice')).toHaveTextContent(
      'Aprovação e pedido ficam no Promo Champions',
    );
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('coordenação também não converte no Gifts', () => {
    auth.isSupervisorOrAbove = true;
    renderBtn(quote({ seller_id: 'outro' }));
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
    expect(screen.getByTestId('quote-champions-ownership-notice')).toBeInTheDocument();
  });

  it('status que não é aprovado: nada', () => {
    renderBtn(quote({ status: 'sent' }));
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
    expect(screen.queryByTestId('quote-order-badge')).toBeNull();
    expect(screen.queryByTestId('quote-champions-ownership-notice')).toBeNull();
  });

  it('já convertido: mostra o selo do pedido, sem botão de converter', () => {
    orderLink.mockReturnValue({ data: { id: 'o1', order_number: '1001' } });
    renderBtn(quote({ status: 'converted' }));
    expect(screen.getByTestId('quote-order-badge')).toHaveTextContent('1001');
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
  });
});
