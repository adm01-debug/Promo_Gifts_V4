import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { calls, state } = vi.hoisted(() => ({
  calls: [] as Array<[string, string, unknown[]]>,
  state: { fail: false },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      let head = false;
      const builder: Record<string, unknown> = {};
      for (const method of ['gte', 'or', 'order', 'eq', 'in', 'range']) {
        builder[method] = (...args: unknown[]) => {
          calls.push([table, method, args]);
          return builder;
        };
      }
      builder.select = (_columns: string, options?: { head?: boolean }) => {
        head = !!options?.head;
        return builder;
      };
      builder.then = (resolve: (value: unknown) => unknown) => {
        if (state.fail) return resolve({ data: null, count: null, error: new Error('rls') });
        if (head) return resolve({ data: null, count: 3, error: null });
        const data =
          table === 'quotes'
            ? [
                { id: 'o1', total: 100 },
                { id: 'o2', total: 50.5 },
              ]
            : [
                { product_name: 'Caneca', quantity: 10 },
                { product_name: 'Caneca', quantity: 5 },
              ];
        return resolve({ data, error: null });
      };
      return builder;
    },
  },
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, rolesLoaded: true }),
}));
vi.mock('@/hooks/common', () => ({ useCurrentOrgId: () => null }));
vi.mock('@/lib/auth/visibility-scope', () => ({ useSalesScope: () => 'self' }));

import { SalesKpiWidget } from '../SalesKpiWidget';
import { rankProducts } from '../salesKpis';

const renderWidget = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SalesKpiWidget />
    </QueryClientProvider>,
  );

describe('SalesKpiWidget', () => {
  beforeEach(() => {
    calls.length = 0;
    state.fail = false;
  });

  it('mostra orçamentos, valor e produtos do próprio vendedor', async () => {
    renderWidget();

    expect(await screen.findByText('Caneca')).toBeTruthy();
    expect(screen.getByText('15 un.')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText(/150,50/)).toBeTruthy();
    expect(calls).toContainEqual(['quotes', 'eq', ['seller_id', 'u1']]);
  });

  it('avisa quando a leitura falha em vez de mostrar zero', async () => {
    state.fail = true;
    renderWidget();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Orçamentos feitos')).toBeNull();
  });

  it('ordena os produtos pela quantidade e ignora item sem nome', () => {
    expect(
      rankProducts([
        { product_name: 'A', quantity: 1 },
        { product_name: null, quantity: 9 },
        { product_name: 'B', quantity: 2 },
      ]),
    ).toEqual([
      { name: 'B', quantity: 2 },
      { name: 'A', quantity: 1 },
    ]);
  });
});
