import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
  it('aprovado + vendedor responsável: mostra o botão e converte após confirmar', async () => {
    mutateAsync.mockResolvedValue({ id: 'o1', order_number: '1001', status: 'confirmed' });
    renderBtn(quote());
    await userEvent.click(screen.getByTestId('quote-convert-to-order'));
    expect(screen.getByText('Cliente: ACME')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('quote-convert-dialog-yes'));
    expect(mutateAsync).toHaveBeenCalledWith({ quoteId: 'q1', sellerId: 'u1' });
  });

  it('não é o vendedor nem coordenação: sem botão', () => {
    renderBtn(quote({ seller_id: 'outro' }));
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
  });

  it('coordenação vê o botão do orçamento de outro vendedor', () => {
    auth.isSupervisorOrAbove = true;
    renderBtn(quote({ seller_id: 'outro' }));
    expect(screen.getByTestId('quote-convert-to-order')).toBeInTheDocument();
  });

  it('status que não é aprovado: nada', () => {
    renderBtn(quote({ status: 'sent' }));
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
    expect(screen.queryByTestId('quote-order-badge')).toBeNull();
  });

  it('já convertido: mostra o selo do pedido, sem botão de converter', () => {
    orderLink.mockReturnValue({ data: { id: 'o1', order_number: '1001' } });
    renderBtn(quote({ status: 'converted' }));
    expect(screen.getByTestId('quote-order-badge')).toHaveTextContent('1001');
    expect(screen.queryByTestId('quote-convert-to-order')).toBeNull();
  });
});
