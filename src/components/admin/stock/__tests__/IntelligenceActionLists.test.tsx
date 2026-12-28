import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IntelligenceActionLists } from '../IntelligenceActionLists';

const invoke = vi.fn();
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: (o: unknown) => invoke(o) }));

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <IntelligenceActionLists />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  invoke.mockReset();
  invoke.mockImplementation((o: { table: string; filters: Record<string, unknown> }) =>
    Promise.resolve(
      o.table === 'products'
        ? { records: [{ id: 'p1', name: 'Caneca Térmica', sku: 'CT-1' }], count: 1 }
        : {
            records: [{ product_id: 'p1', total_current_stock: 1200, total_depleted_30d: 30 }],
            count: 603,
          },
    ),
  );
});

describe('IntelligenceActionLists', () => {
  it('abre nos quentes e troca para os parados', async () => {
    abrir();
    expect(await screen.findByRole('link', { name: 'Caneca Térmica' })).toHaveAttribute(
      'href',
      '/produto/p1',
    );
    expect(screen.getByText('1 de 603')).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { is_hot_product: true } }),
    );

    await userEvent.click(screen.getByRole('tab', { name: 'Parados' }));
    await screen.findByRole('link', { name: 'Caneca Térmica' });
    expect(invoke).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { is_stagnant: true } }),
    );
  });

  it('erro de leitura aparece com nova tentativa', async () => {
    invoke.mockRejectedValue(new Error('sem permissão'));
    abrir();
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
