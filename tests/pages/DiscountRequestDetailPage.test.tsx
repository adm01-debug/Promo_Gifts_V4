import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

const maybeSingleMock = vi.fn();
const rpcMock = vi.fn();
let auth: Record<string, unknown>;
const fromMock = vi.fn((table: string) => {
  if (table !== 'discount_approval_requests') throw new Error(`Unexpected table mock: ${table}`);
  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({ maybeSingle: maybeSingleMock }),
    }),
  };
});

const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
const navigateMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: fromMock,
    rpc: rpcMock,
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => auth,
}));

vi.mock('@/components/admin/DiscountApprovalAuditTrail', () => ({
  DiscountApprovalAuditTrail: ({ requestId }: { requestId: string }) => (
    <div data-testid="audit-trail">audit:{requestId}</div>
  ),
}));

vi.mock('@/components/seo/PageSEO', () => ({
  PageSEO: () => null,
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/admin/aprovacoes-desconto/req-1']}>
          <Routes>
            <Route path="/admin/aprovacoes-desconto/:id" element={<Page />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

const baseRow = {
  id: 'req-1',
  quote_id: 'quote-1',
  seller_id: 'seller-1',
  requested_discount_percent: 12,
  max_allowed_percent: 10,
  seller_notes: 'cliente prioritario',
  admin_notes: null,
  status: 'pending' as const,
  created_at: '2026-08-27T12:00:00.000Z',
  responded_at: null,
  version: 3,
  quotes: {
    seller_id: 'seller-1',
    created_by: 'seller-1',
    assigned_to: null,
    quote_number: 'Q-001',
    client_name: 'ACME',
    client_company: 'ACME Ltda',
    total: 1000,
    real_discount_percent: 0,
  },
  seller: {
    full_name: 'Vendedor Teste',
    email: 'seller@test.local',
  },
};

let Page: typeof import('@/pages/admin/DiscountRequestDetailPage').default;

beforeEach(async () => {
  vi.clearAllMocks();
  if (!Page) {
    Page = (await import('@/pages/admin/DiscountRequestDetailPage')).default;
  }
  maybeSingleMock.mockResolvedValue({ data: baseRow, error: null });
  auth = { user: { id: 'admin-1' }, isAdmin: true, isCoordenador: false, rolesLoaded: true };
  rpcMock.mockImplementation((fn: string) =>
    Promise.resolve(
      fn === 'quote_vendedores'
        ? {
            data: [
              { user_id: 'seller-1', nome: 'Ana Vendedora', ativo: true },
              { user_id: 'seller-2', nome: 'Beto Vendedor', ativo: true },
              { user_id: 'seller-3', nome: 'Caio Desativado', ativo: false },
            ],
            error: null,
          }
        : fn === 'quote_margin_alert'
          ? { data: null, error: new Error('sem margem no teste') }
          : { data: { status: 'approved' }, error: null },
    ),
  );
});

const decisao = () =>
  rpcMock.mock.calls.filter(([fn]) => fn === 'respond_discount_approval_transactional');

describe('DiscountRequestDetailPage', () => {
  it('decide pela rotina do banco, com a versão lida', async () => {
    renderPage();
    await userEvent.click(await screen.findByTestId('discount-request-approve'));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Desconto aprovado!'));
    expect(decisao()).toEqual([
      [
        'respond_discount_approval_transactional',
        { _request_id: 'req-1', _approved: true, _admin_notes: undefined, _expected_version: 3 },
      ],
    ]);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it('não reporta sucesso quando o banco recusa', async () => {
    rpcMock.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === 'quote_vendedores'
          ? { data: [], error: null }
          : { data: null, error: { code: '42501', message: 'Este orçamento é seu' } },
      ),
    );
    renderPage();
    await userEvent.click(await screen.findByTestId('discount-request-reject'));

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(
        'Você não pode decidir este pedido: o orçamento é seu ou está fora do seu acesso.',
        { duration: 8000 },
      ),
    );
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it('coordenador abre o pedido e vê o nome do vendedor pela lista', async () => {
    auth = { user: { id: 'coord-1' }, isAdmin: false, isCoordenador: true, rolesLoaded: true };
    maybeSingleMock.mockResolvedValue({ data: { ...baseRow, seller: null }, error: null });
    renderPage();

    expect(await screen.findByText('Ana Vendedora')).toBeInTheDocument();
    expect(screen.getByTestId('discount-request-approve')).toBeEnabled();
    expect(screen.getByTestId('quote-seller-switch')).toBeInTheDocument();
  });

  it('coordenador não recebe os botões no orçamento dele', async () => {
    auth = { user: { id: 'seller-1' }, isAdmin: false, isCoordenador: true, rolesLoaded: true };
    renderPage();

    expect(await screen.findByTestId('discount-request-own')).toBeInTheDocument();
    expect(screen.queryByTestId('discount-request-approve')).not.toBeInTheDocument();
  });

  it('vendedor comum não carrega o pedido', async () => {
    auth = { user: { id: 'x' }, isAdmin: false, isCoordenador: false, rolesLoaded: true };
    renderPage();
    expect(await screen.findByTestId('app-access-denied')).toBeInTheDocument();
    expect(fromMock).not.toHaveBeenCalled();
  });
});
