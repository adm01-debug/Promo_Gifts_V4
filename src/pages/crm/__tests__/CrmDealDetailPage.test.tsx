import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RlsDeniedError } from '@/lib/security/sanitize-error';
import type { CrmDeal, CrmDealItem } from '@/types/crmDeals';

const refetchMock = vi.fn();
const mutateMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
let mutationPending = false;

type HookState = {
  data: { deal: CrmDeal; items: CrmDealItem[] } | null | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: typeof refetchMock;
  isFetching: boolean;
};

let hookState: HookState;

vi.mock('@/hooks/crm/useCrmDeals', () => ({
  useCrmDeal: () => hookState,
  useUpdateCrmDealStage: () => ({ mutate: mutateMock, isPending: mutationPending }),
}));
vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import CrmDealDetailPage from '@/pages/crm/CrmDealDetailPage';

const deal: CrmDeal = {
  id: 'deal-1',
  quote_id: 'quote-1',
  deal_number: 42,
  organization_id: null,
  title: 'Brindes de fim de ano',
  stage: 'proposal_sent',
  status: 'open',
  amount: 1250.5,
  currency: 'BRL',
  quote_number: 'ORC-2026-0042',
  client_id: null,
  contact_id: null,
  client_name: 'Maria Silva',
  client_company: 'Acme Ltda',
  client_email: 'maria@acme.com',
  client_phone: '11999999999',
  seller_id: null,
  pdf_url: 'https://storage.example.com/proposta.pdf',
  source: 'promo_gifts',
  created_by: null,
  created_at: '2026-12-20T12:00:00.000Z',
  updated_at: '2026-12-20T12:00:00.000Z',
  last_synced_at: '2026-12-20T12:00:00.000Z',
  closed_at: null,
  stage_source: 'quote',
};

const item = (overrides: Partial<CrmDealItem> = {}): CrmDealItem => ({
  id: 'item-1',
  deal_id: 'deal-1',
  quote_item_id: 'qi-1',
  product_id: null,
  product_sku: 'SKU-001',
  product_name: 'Caneca personalizada',
  color_name: 'Branco',
  quantity: 10,
  unit_price: 25,
  subtotal: 250,
  created_at: '2026-12-20T12:00:00.000Z',
  ...overrides,
});

function setState(partial: Partial<HookState>) {
  hookState = {
    data: { deal, items: [item()] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: refetchMock,
    isFetching: false,
    ...partial,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/crm/negocios/deal-1']}>
      <Routes>
        <Route path="/crm/negocios" element={<div data-testid="deals-list-stub" />} />
        <Route path="/crm/negocios/:dealId" element={<CrmDealDetailPage />} />
        <Route path="/orcamentos/:id" element={<div data-testid="quote-stub" />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  refetchMock.mockReset();
  mutateMock.mockReset();
  toastSuccessMock.mockReset();
  toastErrorMock.mockReset();
  mutationPending = false;
  // O Select do Radix usa estas APIs de ponteiro, ausentes no jsdom.
  Element.prototype.hasPointerCapture = vi.fn(
    () => false,
  ) as unknown as Element['hasPointerCapture'];
  Element.prototype.setPointerCapture = vi.fn() as unknown as Element['setPointerCapture'];
  Element.prototype.releasePointerCapture =
    vi.fn() as unknown as Element['releasePointerCapture'];
  Element.prototype.scrollIntoView = vi.fn() as unknown as Element['scrollIntoView'];
  setState({});
});

const openStageSelect = async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  await user.click(screen.getByTestId('crm-deal-stage-select'));
  return user;
};

describe('CrmDealDetailPage', () => {
  it('mostra skeleton durante o carregamento', () => {
    setState({ isLoading: true, data: undefined });
    renderPage();
    expect(screen.getByTestId('crm-deal-detail-skeleton')).toBeInTheDocument();
  });

  it('mostra erro com ação de tentar novamente', () => {
    setState({ isError: true, data: undefined, error: new Error('sem permissão') });
    renderPage();
    expect(screen.getByTestId('crm-deal-detail-error')).toBeInTheDocument();
    expect(screen.getByText('sem permissão')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
  });

  it('mostra não encontrado quando o negócio não existe ou não é visível', () => {
    setState({ data: null });
    renderPage();
    expect(screen.getByText('Negócio não encontrado')).toBeInTheDocument();
  });

  it('renderiza os dados do negócio, itens e total', () => {
    setState({
      data: {
        deal,
        items: [
          item(),
          item({
            id: 'item-2',
            product_name: 'ECOBAG',
            product_sku: 'SKU-002',
            color_name: null,
            quantity: 2,
            unit_price: 50,
            subtotal: 100,
          }),
        ],
      },
    });
    renderPage();
    expect(screen.getByTestId('crm-deal-number')).toHaveTextContent('NEG-00042');
    expect(screen.getByRole('heading', { name: /Brindes de fim de ano/ })).toBeInTheDocument();
    expect(screen.getAllByText('Acme Ltda — Maria Silva').length).toBeGreaterThan(0);
    expect(screen.getByTestId('crm-deal-amount')).toHaveTextContent('1.250,50');
    expect(screen.getByTestId('crm-deal-stage')).toHaveTextContent('Proposta enviada');
    expect(screen.getByText('Caneca personalizada')).toBeInTheDocument();
    expect(screen.getByText('SKU-002')).toBeInTheDocument();
    expect(screen.getByTestId('crm-deal-items-total')).toHaveTextContent('350,00');
  });

  it('expõe o link do PDF da proposta quando existe', () => {
    setState({});
    renderPage();
    const link = screen.getByTestId('crm-deal-pdf-link');
    expect(link).toHaveAttribute('href', 'https://storage.example.com/proposta.pdf');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('não mostra link de PDF quando o negócio não tem PDF', () => {
    setState({ data: { deal: { ...deal, pdf_url: null }, items: [] } });
    renderPage();
    expect(screen.queryByTestId('crm-deal-pdf-link')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhum item registrado neste negócio.')).toBeInTheDocument();
  });

  it('abre o orçamento de origem ao clicar em Abrir orçamento', () => {
    setState({});
    renderPage();
    fireEvent.click(screen.getByTestId('crm-deal-open-quote'));
    expect(screen.getByTestId('quote-stub')).toBeInTheDocument();
  });

  it('volta para a lista ao clicar em Negócios', () => {
    setState({});
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Negócios/ }));
    expect(screen.getByTestId('deals-list-stub')).toBeInTheDocument();
  });

  it('mostra a etapa atual e que ela veio do orçamento', () => {
    renderPage();
    expect(screen.getByTestId('crm-deal-stage-select')).toHaveTextContent('Proposta enviada');
    expect(screen.getByTestId('crm-deal-stage-source')).toHaveTextContent('Automática (orçamento)');
  });

  it('indica quando a etapa foi ajustada manualmente no funil', () => {
    setState({ data: { deal: { ...deal, stage_source: 'manual' }, items: [] } });
    renderPage();
    expect(screen.getByTestId('crm-deal-stage-source')).toHaveTextContent('Manual (funil)');
  });

  it('move o negócio para outra etapa e avisa quando dá certo', async () => {
    mutateMock.mockImplementation(
      (input: { dealId: string; stage: string }, opts?: { onSuccess?: (r: unknown) => void }) => {
        opts?.onSuccess?.({
          ok: true,
          deal_id: input.dealId,
          stage: input.stage,
          stage_source: 'manual',
          status: 'open',
        });
      },
    );
    renderPage();
    const user = await openStageSelect();
    await user.click(await screen.findByRole('option', { name: 'Em negociação' }));

    expect(mutateMock).toHaveBeenCalledWith(
      { dealId: 'deal-1', stage: 'negotiation' },
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
    expect(toastSuccessMock).toHaveBeenCalledWith('Negócio movido para Em negociação.');
  });

  it('mostra o erro do banco quando a mudança de etapa é recusada', async () => {
    mutateMock.mockImplementation(
      (_input: unknown, opts?: { onError?: (e: Error) => void }) => {
        // A RPC devolve {ok:false,error} e o hook embrulha em RlsDeniedError.
        opts?.onError?.(
          new RlsDeniedError('Você não tem permissão para mover este negócio.'),
        );
      },
    );
    renderPage();
    const user = await openStageSelect();
    await user.click(await screen.findByRole('option', { name: 'Ganho' }));

    expect(toastErrorMock).toHaveBeenCalledWith(
      'Você não tem permissão para mover este negócio.',
    );
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it('desabilita o seletor de etapa enquanto está salvando', () => {
    mutationPending = true;
    renderPage();
    expect(screen.getByTestId('crm-deal-stage-select')).toBeDisabled();
  });
});

