import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuoteChangeRequests } from '../QuoteChangeRequests';

const order = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ order }) }) }) },
}));

const montar = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <QuoteChangeRequests quoteId="q1" />
    </QueryClientProvider>,
  );
const pedido = {
  id: 'm1',
  change_text: 'Trocar a caneta por verde',
  change_channel: 'whatsapp',
  occurred_at: '2026-12-27T15:30:00-03:00',
};

describe('QuoteChangeRequests', () => {
  beforeEach(() => order.mockReset());

  it('mostra o que o cliente pediu, quando e por onde', async () => {
    order.mockResolvedValue({ data: [pedido], error: null });
    montar();
    const secao = await screen.findByTestId('quote-change-requests');
    expect(secao).toHaveTextContent('Trocar a caneta por verde');
    expect(secao).toHaveTextContent('27/12/2026 às 15:30 · WhatsApp');
  });

  it('sem pedido não ocupa espaço', async () => {
    order.mockResolvedValue({ data: [], error: null });
    const { container } = montar();
    await waitFor(() => expect(order).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('erro de leitura avisa e deixa tentar de novo', async () => {
    order.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    montar();
    order.mockResolvedValue({ data: [pedido], error: null });
    fireEvent.click(await screen.findByText('Tentar de novo'));
    expect(await screen.findByTestId('quote-change-requests')).toBeInTheDocument();
  });
});
