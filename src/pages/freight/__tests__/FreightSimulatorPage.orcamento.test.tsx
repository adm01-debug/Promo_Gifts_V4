/**
 * "Levar para orçamento": kits multiplicam as peças, a quantidade começa no mínimo, produto
 * sem preço aparece na busca e o rascunho anterior não se perde.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FreightSimulatorPage from '@/pages/freight/FreightSimulatorPage';
import { CANETA } from '@/lib/freight/__tests__/fixtures/products';
import { fromSimulado } from '@/components/freight-plan/__tests__/freightPlanCard.harness';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => fromSimulado(tabela) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const buscaMock = vi.fn();
vi.mock('@/hooks/quotes/useQuoteBuilderState.helpers', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, loadQuoteSearchProducts: (search: string) => buscaMock(search) };
});

async function adicionar(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('simulator-open-search'));
  await user.click(await screen.findByTestId(`product-search-option-${CANETA.id}`));
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FreightSimulatorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  buscaMock.mockReset();
  buscaMock.mockResolvedValue([
    { id: CANETA.id, name: CANETA.name, sku: CANETA.sku, price: 0, images: null, minQuantity: 50 },
  ]);
});

describe('FreightSimulatorPage → orçamento', () => {
  it('começa no mínimo, multiplica pelos kits e preserva o rascunho anterior', async () => {
    const antigo = JSON.stringify({ data: { items: [{ product_id: 'antigo' }] } });
    localStorage.setItem('quote_builder_autosave', antigo);
    const user = userEvent.setup();
    renderPage();

    await adicionar(user);
    expect(screen.getByTestId(`simulator-qty-${CANETA.id}`)).toHaveValue(50);

    fireEvent.change(screen.getByTestId('simulator-kit-quantity'), { target: { value: '3' } });
    const carry = screen.getByTestId('simulator-carry-to-quote');
    await waitFor(() => expect(carry).toBeEnabled());
    await user.click(carry);

    const novo = JSON.parse(localStorage.getItem('quote_builder_autosave') ?? '{}');
    expect(novo.data.items[0].quantity).toBe(150);
    const guardadas = Object.keys(localStorage).filter((k) =>
      k.startsWith('quote_builder_autosave:'),
    );
    expect(guardadas).toHaveLength(1);
    expect(localStorage.getItem(guardadas[0] ?? '')).toBe(antigo);
  });
});
