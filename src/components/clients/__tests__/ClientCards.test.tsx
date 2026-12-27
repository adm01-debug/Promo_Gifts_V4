import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';

const { selectCrmMock, quotesResult } = vi.hoisted(() => ({
  selectCrmMock: vi.fn(),
  quotesResult: { value: { data: [] as unknown[], count: 0, error: null as Error | null } },
}));

vi.mock('@/lib/crm-db', () => ({ selectCrm: selectCrmMock }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        limit: async () => quotesResult.value,
      };
      return builder;
    },
  },
}));
vi.mock('@/hooks/bi/useClientOrdersHistory', () => ({
  useClientOrdersHistory: () => ({
    data: { ordersCount: 0, totalLtv: 0, lastOrderAt: null },
    isError: false,
    refetch: vi.fn(),
  }),
}));

import { ClientContactsCard } from '../ClientContactsCard';
import { ClientHistoryCard } from '../ClientHistoryCard';

const renderCard = (ui: ReactElement) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );

describe('ficha do cliente', () => {
  beforeEach(() => {
    selectCrmMock.mockReset();
    quotesResult.value = { data: [], count: 0, error: null };
  });

  it('mostra contato com o e-mail principal', async () => {
    selectCrmMock.mockImplementation(async (table: string) => {
      if (table === 'contacts') return [{ id: 'k1', full_name: 'Bia Lima', cargo: 'Compras' }];
      if (table === 'contact_emails') {
        return [
          { contact_id: 'k1', email: 'outro@exemplo.com', is_primary: false },
          { contact_id: 'k1', email: 'bia@exemplo.com', is_primary: true },
        ];
      }
      return [];
    });
    renderCard(<ClientContactsCard clientId="c1" />);

    expect(await screen.findByText('Bia Lima')).toBeTruthy();
    expect(screen.getByText('bia@exemplo.com')).toBeTruthy();
  });

  it('erro do CRM aparece, não vira "nenhum contato"', async () => {
    selectCrmMock.mockRejectedValue(new Error('timeout'));
    renderCard(<ClientContactsCard clientId="c1" />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Nenhum contato cadastrado no CRM.')).toBeNull();
  });

  it('lista os orçamentos do cliente com link', async () => {
    quotesResult.value = {
      data: [{ id: 'q1', quote_number: '0001/26', status: 'draft', total: 10, created_at: null }],
      count: 1,
      error: null,
    };
    renderCard(<ClientHistoryCard clientId="c1" />);

    const link = await screen.findByRole('link', { name: /0001\/26/ });
    expect(link.getAttribute('href')).toBe('/orcamentos/q1');
  });
});
