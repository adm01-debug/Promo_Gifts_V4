/**
 * Testes — AdminDescontinuadosPage
 * Prova que a tela existe montada (KPIs + filtros + tabela + painel de
 * aprovacao) e que a paginacao respeita o total devolvido pela RPC.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import AdminDescontinuadosPage from '@/pages/admin/AdminDescontinuadosPage';

// SpotRemovedSweepPanel (filho da pagina) usa useQuery: sem provider o render
// quebra com "No QueryClient set". retry:false para o teste nao esperar backoff.
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminDescontinuadosPage />
    </QueryClientProvider>,
  );
}

vi.mock('@/hooks/products/useDiscontinuedProducts', () => ({
  BULK_DEACTIVATION_MAX: 200,
  useDiscontinuedStats: () => ({
    data: {
      total_ativos: 8047,
      total_stock_zero: 1757,
      total_inativos: 413,
      pendentes_aprovacao: 0,
      por_fornecedor: [
        {
          supplier_id: 'd6718a29-e954-4c1b-bd84-03ea24884900',
          supplier_code: 'XBZ',
          supplier_name: 'XBZ Brindes',
          total_ativos: 4468,
          stock_zero: 1015,
          inativos: 385,
          pendentes: 0,
        },
      ],
    },
    isLoading: false,
    isError: false,
  }),
  useDiscontinuedProducts: () => ({
    data: { items: [], total: 1757, limit: 25, offset: 0 },
    isLoading: false,
    isError: false,
  }),
  useDeactivationRequests: () => ({ data: [], isLoading: false, isError: false }),
  useRequestDeactivation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  // A pagina ganhou o pedido em lote (useBulkRequestDeactivation); o mock tinha
  // ficado para tras e o render abortava antes de montar qualquer KPI.
  useBulkRequestDeactivation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useApproveDeactivation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRejectDeactivation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/products/useDimensionQuality', () => ({
  DIMENSION_QUALITY_LIMIT: 300,
  useDimensionQuality: () => ({
    data: undefined,
    isLoading: true,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('AdminDescontinuadosPage', () => {
  it('monta KPIs, filtros, painel de aprovacao e tabela', () => {
    renderPage();
    expect(screen.getByTestId('page-title-descontinuados')).toBeInTheDocument();
    expect(screen.getByTestId('discontinued-kpis')).toHaveTextContent('1.757');
    expect(screen.getByTestId('filter-status')).toBeInTheDocument();
    expect(screen.getByTestId('filter-supplier')).toBeInTheDocument();
    expect(screen.getByTestId('filter-search')).toBeInTheDocument();
    expect(screen.getByTestId('deactivation-requests-panel')).toBeInTheDocument();
    expect(screen.getByTestId('discontinued-table-empty')).toBeInTheDocument();
  });

  it('mostra a paginacao quando o total passa de uma pagina', () => {
    renderPage();
    expect(screen.getByTestId('discontinued-pagination')).toHaveTextContent('de 1.757');
  });
});
