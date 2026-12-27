import { describe, it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MyClientsWidget } from '../MyClientsWidget';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      from(table);
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => Promise.resolve({ data: [], error: null }),
      };
      return query;
    },
  },
}));

describe('MyClientsWidget', () => {
  it('busca de novo ao voltar ao painel, mesmo dentro do tempo de cache', async () => {
    const client = new QueryClient();
    const tree = (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <MyClientsWidget />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const first = render(tree);
    await waitFor(() => expect(from).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(client.isFetching()).toBe(0));
    first.unmount();
    render(tree);

    await waitFor(() => expect(from).toHaveBeenCalledTimes(4));
  });
});
