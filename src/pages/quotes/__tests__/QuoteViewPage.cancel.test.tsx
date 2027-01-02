/**
 * QuoteViewPage — o menu só cancela; recusa do banco mantém o orçamento na tela.
 */
const { rpcCancel, toastSuccess, toastError } = vi.hoisted(() => ({
  rpcCancel: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('@/services/quoteLifecycleService', () => ({
  quoteLifecycleService: {
    cancelQuote: rpcCancel,
    fetchOrderByQuote: vi.fn().mockResolvedValue(null),
  },
}));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ReactRouterDom from 'react-router-dom';

const { navigate, cancelQuote, fetchQuote } = vi.hoisted(() => ({
  navigate: vi.fn(),
  cancelQuote: vi.fn(),
  fetchQuote: vi.fn(),
}));

const QUOTE_ID = 'quote-123';

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactRouterDom>();
  return {
    ...actual,
    useParams: () => ({ id: QUOTE_ID }),
    useNavigate: () => navigate,
  };
});

vi.mock('@/hooks/quotes', () => ({
  useQuotes: () => ({
    fetchQuote,
    logQuoteHistory: vi.fn(),
    duplicateQuote: vi.fn(),
    cancelQuote,
    createQuote: vi.fn(),
  }),
  useDiscountApproval: () => ({ getApprovalStatus: vi.fn().mockResolvedValue(null) }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, profile: null }),
}));

vi.mock('@/lib/crm-db', () => ({ selectCrmById: vi.fn() }));

vi.mock('@/utils/proposalPdfReactGenerator', () => ({
  generateProposalPDFv2: vi.fn(),
  downloadPDF: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), functions: { invoke: vi.fn() } },
}));

// Componentes pesados/irrelevantes para o fluxo de cancelamento.
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/quotes/QuoteStatusTimeline', () => ({ QuoteStatusTimeline: () => null }));
vi.mock('@/components/quotes/QuoteConvertToOrderButton', () => ({
  QuoteConvertToOrderButton: () => null,
}));
vi.mock('@/components/quotes/QuoteCancelDialog', () => ({
  QuoteCancelDialog: () => null,
  QuoteCancelMenuItem: () => null,
}));
vi.mock('@/components/quotes/QuoteMobileActionBar', () => ({ QuoteMobileActionBar: () => null }));
vi.mock('@/components/quotes/QuoteVersionHistory', () => ({ QuoteVersionHistory: () => null }));
vi.mock('@/components/quotes/QuoteHistoryPanel', () => ({ QuoteHistoryPanel: () => null }));
vi.mock('@/components/quotes/PdfGenerationDialog', () => ({ PdfGenerationDialog: () => null }));
vi.mock('@/components/quotes/QuoteClientInfo', () => ({ QuoteClientInfo: () => null }));
vi.mock('@/components/quotes/QuoteItemsTable', () => ({ QuoteItemsTable: () => null }));
vi.mock('@/components/quotes/QuoteTotalsSummary', () => ({ QuoteTotalsSummary: () => null }));
// Card de prazo: hooks de rede próprios, irrelevantes para o fluxo de cancelamento.
vi.mock('@/components/freight-plan/ProductionLeadTimeCard', () => ({
  ProductionLeadTimeCard: () => null,
}));

import QuoteViewPage from '../QuoteViewPage';

const QUOTE = {
  id: QUOTE_ID,
  quote_number: 'ORC-0001',
  status: 'draft',
  created_at: '2026-01-10T12:00:00Z',
  updated_at: '2026-01-10T12:00:00Z',
  client_name: 'Cliente Teste',
  items: [],
};

async function openMenu() {
  const user = userEvent.setup();
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <QuoteViewPage />
    </QueryClientProvider>,
  );
  await user.click(await screen.findByRole('button', { name: 'Mais opções' }));
  return user;
}

describe('QuoteViewPage — menu do orçamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchQuote.mockResolvedValue(QUOTE);
    rpcCancel.mockResolvedValue(undefined);
  });

  it('oferece cancelar e não oferece excluir', async () => {
    await openMenu();
    expect(await screen.findByTestId('quote-actions-cancel')).toHaveTextContent(
      'Cancelar orçamento',
    );
    expect(screen.queryByRole('menuitem', { name: /excluir|apagar/i })).not.toBeInTheDocument();
  });

  it('confirmar chama o cancelamento do orçamento aberto', async () => {
    const user = await openMenu();
    await user.click(await screen.findByTestId('quote-actions-cancel'));
    await user.click(await screen.findByTestId('quote-cancel-dialog-yes'));
    await waitFor(() => expect(rpcCancel).toHaveBeenCalledExactlyOnceWith(QUOTE_ID));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Orçamento cancelado.'));
  });

  it('banco recusa: mensagem de falha, sem sucesso e sem sair da tela', async () => {
    rpcCancel.mockRejectedValue(new Error('Sem permissão'));
    const user = await openMenu();
    await user.click(await screen.findByTestId('quote-actions-cancel'));
    await user.click(await screen.findByTestId('quote-cancel-dialog-yes'));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Não foi possível cancelar', expect.anything()),
    );
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
