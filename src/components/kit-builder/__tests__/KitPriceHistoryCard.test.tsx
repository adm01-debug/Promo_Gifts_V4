import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const limit = vi.fn();
vi.mock('@/integrations/supabase/client', () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    gt: () => chain,
    neq: () => chain,
    order: () => chain,
    limit: (...args: unknown[]) => limit(...args),
  };
  return { supabase: { from: () => chain } };
});

import { KitPriceHistoryCard } from '../KitPriceHistoryCard';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

// Preços por kit: 100, 110, 120, 130, 140 (o último veio como lote de 10).
const HISTORY = [
  { total_price: 100, kit_quantity: 1 },
  { total_price: 110, kit_quantity: 1 },
  { total_price: 120, kit_quantity: 1 },
  { total_price: 130, kit_quantity: 1 },
  { total_price: 1400, kit_quantity: 10 },
];

beforeEach(() => {
  limit.mockReset();
});

describe('KitPriceHistoryCard', () => {
  it.each([
    [200, 'Este kit está acima da faixa usual.'],
    [120, 'Este kit está dentro da faixa usual.'],
    [50, 'Este kit está abaixo da faixa usual.'],
  ])('preço %s: %s', async (price, message) => {
    limit.mockResolvedValue({ data: HISTORY, error: null });
    render(<KitPriceHistoryCard kitType="montado" unitPrice={price} />, { wrapper });

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('com menos de 5 kits diz que não há histórico, sem faixa', async () => {
    limit.mockResolvedValue({ data: HISTORY.slice(0, 2), error: null });
    render(<KitPriceHistoryCard kitType="montado" unitPrice={120} />, { wrapper });

    expect(await screen.findByText(/Sem histórico suficiente/)).toBeInTheDocument();
    expect(screen.queryByText(/Faixa usual/)).not.toBeInTheDocument();
  });

  it('mostra erro quando a consulta falha', async () => {
    limit.mockResolvedValue({ data: null, error: new Error('falhou') });
    render(<KitPriceHistoryCard kitType="montado" unitPrice={120} />, { wrapper });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
