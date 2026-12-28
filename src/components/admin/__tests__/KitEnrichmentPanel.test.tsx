import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KitEnrichmentPanel } from '../KitEnrichmentPanel';

const { order } = vi.hoisted(() => ({ order: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ order }) }) },
}));

const renderPanel = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <KitEnrichmentPanel />
    </QueryClientProvider>,
  );

describe('KitEnrichmentPanel', () => {
  beforeEach(() => {
    order.mockReset();
  });

  it('mostra a completude por fornecedor', async () => {
    order.mockResolvedValue({
      data: [
        {
          supplier_name: 'Fornecedor A',
          supplier_code: 'A',
          total_components: 10,
          complete: 5,
          partial: 3,
          missing: 2,
          pct_complete: 50,
          pct_useful: 80,
        },
      ],
      error: null,
    });
    renderPanel();

    expect(await screen.findByText('Fornecedor A')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
  });

  it('distingue erro de lista vazia', async () => {
    order.mockResolvedValue({ data: null, error: { message: 'x' } });
    renderPanel();

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar');
  });
});
