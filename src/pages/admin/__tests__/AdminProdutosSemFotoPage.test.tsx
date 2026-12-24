import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  state: {
    isLoading: false,
    isError: false,
    error: null as Error | null,
    data: null as unknown,
  },
  dismissCalls: [] as unknown[],
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
// A pagina passou a montar o SeoAuditSnapshotPanel, que consulta
// `seo_audit_log` via React Query. Aqui interessa so a lista de produtos sem
// foto; o painel novo tem teste proprio.
vi.mock('@/components/seo/SeoAuditSnapshotPanel', () => ({
  SeoAuditSnapshotPanel: () => null,
}));

vi.mock('@/hooks/products/useImagelessProducts', () => ({
  useImagelessProducts: () => ({
    ...mocks.state,
    isSuccess: !mocks.state.isLoading && !mocks.state.isError,
    refetch: vi.fn(),
  }),
  useDismissImagelessAlert: () => ({
    mutate: (vars: unknown) => mocks.dismissCalls.push(vars),
    isPending: false,
  }),
}));

const { default: AdminProdutosSemFotoPage } =
  await import('@/pages/admin/AdminProdutosSemFotoPage');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null, children));
  return render(createElement(AdminProdutosSemFotoPage), { wrapper });
}

const DADOS = {
  openTotal: 3,
  over90Days: 1,
  oldestDays: 163,
  bySupplier: [
    { name: 'XBZ Brindes', count: 2 },
    { name: 'Só Marcas', count: 1 },
  ],
  alerts: [
    {
      id: 'a1',
      productId: 'p1',
      supplierId: 's1',
      supplierName: 'XBZ Brindes',
      skuPromo: 'XBZ-100',
      productName: 'Caneca térmica',
      detectedAt: '2026-06-26T18:29:00Z',
      daysOpen: 163,
    },
    {
      id: 'a2',
      productId: 'p2',
      supplierId: 's1',
      supplierName: 'XBZ Brindes',
      skuPromo: 'XBZ-200',
      productName: 'Mochila executiva',
      detectedAt: '2026-11-20T10:00:00Z',
      daysOpen: 16,
    },
    {
      id: 'a3',
      productId: 'p3',
      supplierId: 's2',
      supplierName: 'Só Marcas',
      skuPromo: 'SM-7',
      productName: 'Chaveiro metálico',
      detectedAt: '2026-12-01T10:00:00Z',
      daysOpen: 5,
    },
  ],
};

beforeEach(() => {
  mocks.state = { isLoading: false, isError: false, error: null, data: DADOS };
  mocks.dismissCalls = [];
});

describe('AdminProdutosSemFotoPage', () => {
  it('mostra os KPIs medidos e uma linha por produto', () => {
    renderPage();
    expect(screen.getByTestId('page-title-sem-foto')).toBeInTheDocument();
    expect(screen.getByTestId('sem-foto-kpis')).toBeInTheDocument();
    expect(screen.getAllByText('163 dias').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('sem-foto-row')).toHaveLength(3);
  });

  it('filtra por SKU digitado na busca', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByTestId('filter-search'), 'SM-7');
    expect(screen.getAllByTestId('sem-foto-row')).toHaveLength(1);
    expect(screen.getByText('Chaveiro metálico')).toBeInTheDocument();
  });

  it('aponta "Adicionar foto" para o editor do produto', () => {
    renderPage();
    const links = screen.getAllByRole('link', { name: 'Adicionar foto' });
    expect(links[0]).toHaveAttribute('href', '/admin/cadastros/produto/p1');
  });

  it('exige justificativa de 5 caracteres para dispensar', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getAllByTestId('row-dismiss-button')[0]);
    const submit = screen.getByTestId('dismiss-submit');
    expect(submit).toBeDisabled();
    await user.type(screen.getByTestId('dismiss-notes'), 'brinde interno');
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(mocks.dismissCalls[0]).toMatchObject({ alertId: 'a1', notes: 'brinde interno' });
  });

  it('mostra estado vazio quando o filtro nao casa', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByTestId('filter-search'), 'nao-existe-xyz');
    expect(screen.getByTestId('sem-foto-empty')).toBeInTheDocument();
  });

  it('mostra erro e esqueleto conforme o estado da consulta', async () => {
    mocks.state = {
      isLoading: false,
      isError: true,
      error: new Error('permission denied'),
      data: null,
    };
    const { unmount } = renderPage();
    await waitFor(() => expect(screen.getByTestId('sem-foto-error')).toBeInTheDocument());
    expect(screen.getByText('permission denied')).toBeInTheDocument();
    unmount();

    mocks.state = { isLoading: true, isError: false, error: null, data: null };
    renderPage();
    expect(screen.getByTestId('sem-foto-loading')).toBeInTheDocument();
  });
});
