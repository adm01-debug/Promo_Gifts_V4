import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  suppliers: [{ id: 's1', name: 'XBZ Brindes' }],
  missing: 3743,
}));

vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: h.rpc }));
vi.mock('sonner', () => ({ toast: h.toast }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'suppliers') {
        return { select: () => ({ order: () => Promise.resolve({ data: h.suppliers, error: null }) }) };
      }
      return {
        select: () => ({
          is: () => ({ eq: () => Promise.resolve({ count: h.missing, error: null }) }),
        }),
      };
    },
  },
}));

import { ReprocessCatalogSection } from '../ReprocessCatalogSection';

const productsRow = (processed: number, errors: number, next: string | null) => ({
  data: [{ processed, classified: processed, materials_linked: 0, prices_calculated: processed, errors, next_cursor: next }],
  error: null,
});

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ReprocessCatalogSection />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ReprocessCatalogSection', () => {
  it('automações: roda os lotes e mostra a tabela de contadores', async () => {
    h.rpc
      .mockResolvedValueOnce({
        data: [{ processed: 100, tags_linked: 7, properties_linked: 1, eco_marked: 2, feminine_marked: 0, dates_linked: 4, next_cursor: 'c1' }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ processed: 10, tags_linked: 1, properties_linked: 0, eco_marked: 0, feminine_marked: 0, dates_linked: 0, next_cursor: null }],
        error: null,
      });
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByTestId('reprocess-run'));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.rpc).toHaveBeenCalledTimes(2);
    const result = screen.getByTestId('reprocess-result');
    expect(result).toHaveTextContent('Produtos processados');
    expect(result).toHaveTextContent('110');
    expect(result).toHaveTextContent('2 lotes rodados');
  });

  it('classificar: mostra produtos sem categoria, pede confirmação ao forçar e alerta erros', async () => {
    h.rpc.mockResolvedValueOnce(productsRow(50, 3, null));
    const user = userEvent.setup();
    renderIt();
    await user.selectOptions(screen.getByTestId('reprocess-action'), 'products');
    expect(await screen.findByTestId('reprocess-missing-category')).toHaveTextContent(
      '3.743 produtos ativos estão sem categoria',
    );
    await user.click(screen.getByTestId('reprocess-force'));
    await user.click(screen.getByTestId('reprocess-run'));
    expect(h.rpc).not.toHaveBeenCalled(); // espera a confirmação
    await user.click(await screen.findByRole('button', { name: 'Forçar e rodar' }));
    expect(await screen.findByTestId('reprocess-errors-alert')).toHaveTextContent('3 produtos deram erro');
    expect(h.rpc.mock.calls[0][1]).toMatchObject({ p_force_reclassify: true });
  });

  it('materiais exige escolher o fornecedor', async () => {
    h.rpc.mockResolvedValueOnce({
      data: [{ processed: 5, materials_linked: 4, products_with_materials: 6000, next_cursor: null }],
      error: null,
    });
    const user = userEvent.setup();
    renderIt();
    await user.selectOptions(screen.getByTestId('reprocess-action'), 'materials');
    expect(screen.getByTestId('reprocess-run')).toBeDisabled();
    await screen.findByRole('option', { name: 'XBZ Brindes' });
    await user.selectOptions(screen.getByTestId('reprocess-supplier'), 's1');
    await user.click(screen.getByTestId('reprocess-run'));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.rpc.mock.calls[0][1]).toMatchObject({ p_supplier_id: 's1' });
    expect(screen.getByTestId('reprocess-result')).toHaveTextContent('6.000');
  });

  it('fila vazia mostra "nenhum produto pendente"', async () => {
    h.rpc.mockResolvedValueOnce({
      data: [{ processed: 0, tags_linked: 0, properties_linked: 0, eco_marked: 0, feminine_marked: 0, dates_linked: 0, next_cursor: null }],
      error: null,
    });
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByTestId('reprocess-run'));
    expect(await screen.findByTestId('reprocess-empty')).toBeInTheDocument();
  });

  it('erro de permissão aparece na tela e em toast', async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: 'forbidden: requires admin role' } });
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByTestId('reprocess-run'));
    expect(await screen.findByTestId('reprocess-error')).toHaveTextContent('forbidden');
    expect(h.toast.error).toHaveBeenCalled();
  });
});
