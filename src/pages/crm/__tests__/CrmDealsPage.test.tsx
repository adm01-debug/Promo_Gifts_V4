import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { CrmDeal } from '@/types/crmDeals';

const refetchMock = vi.fn();

type HookState = {
  data: CrmDeal[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: typeof refetchMock;
  isFetching: boolean;
};

let hookState: HookState;

vi.mock('@/hooks/crm/useCrmDeals', () => ({
  useCrmDeals: () => hookState,
  useCreateCrmDeal: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import CrmDealsPage from '@/pages/crm/CrmDealsPage';

const baseDeal = (overrides: Partial<CrmDeal> = {}): CrmDeal => ({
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
  pdf_url: null,
  source: 'promo_gifts',
  created_by: null,
  created_at: '2026-12-20T12:00:00.000Z',
  updated_at: '2026-12-20T12:00:00.000Z',
  last_synced_at: '2026-12-20T12:00:00.000Z',
  closed_at: null,
  stage_source: 'quote',
  ...overrides,
});

function setState(partial: Partial<HookState>) {
  hookState = {
    data: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: refetchMock,
    isFetching: false,
    ...partial,
  };
}

function renderPage(initialEntry = '/crm/negocios') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/crm/negocios" element={<CrmDealsPage />} />
        <Route path="/crm/negocios/:dealId" element={<div data-testid="deal-detail-stub" />} />
        <Route path="/orcamentos" element={<div data-testid="quotes-stub" />} />
        <Route path="/orcamentos/:id" element={<div data-testid="quote-stub" />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  refetchMock.mockReset();
  setState({});
});

describe('CrmDealsPage', () => {
  it('mostra skeleton durante o carregamento', () => {
    setState({ isLoading: true });
    renderPage();
    expect(screen.getByTestId('crm-deals-skeleton')).toBeInTheDocument();
  });

  it('mostra erro com ação de tentar novamente', () => {
    setState({ isError: true, error: new Error('falha de rede') });
    renderPage();
    expect(screen.getByTestId('crm-deals-error')).toBeInTheDocument();
    expect(screen.getByText('falha de rede')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
  });

  it('mostra estado vazio quando não há negócios', () => {
    setState({ data: [] });
    renderPage();
    expect(screen.getByText('Nenhum negócio no CRM ainda')).toBeInTheDocument();
  });

  it('lista os negócios com número, título, cliente e valor', () => {
    setState({
      data: [
        baseDeal(),
        baseDeal({
          id: 'deal-2',
          quote_id: 'quote-2',
          deal_number: 7,
          title: 'Kit onboarding',
          stage: 'won',
          status: 'won',
          amount: 300,
          quote_number: 'ORC-2026-0007',
          client_company: 'Beta SA',
          client_name: 'João',
        }),
      ],
    });
    renderPage();
    expect(screen.getByTestId('crm-deals-list')).toBeInTheDocument();
    expect(screen.getByText('NEG-00042')).toBeInTheDocument();
    expect(screen.getByText('Brindes de fim de ano')).toBeInTheDocument();
    expect(screen.getByText('Acme Ltda — Maria Silva')).toBeInTheDocument();
    expect(screen.getByText('NEG-00007')).toBeInTheDocument();
    expect(screen.getByText('Beta SA — João')).toBeInTheDocument();
    expect(screen.getByTestId('crm-deals-counter')).toHaveTextContent('2 negócio(s) encontrado(s)');
  });

  it('filtra pela etapa informada na URL', () => {
    setState({
      data: [baseDeal(), baseDeal({ id: 'deal-2', deal_number: 7, stage: 'won', status: 'won' })],
    });
    renderPage('/crm/negocios?etapa=won');
    expect(screen.getByText('NEG-00007')).toBeInTheDocument();
    expect(screen.queryByText('NEG-00042')).not.toBeInTheDocument();
    expect(screen.getByTestId('crm-deals-counter')).toHaveTextContent('1 negócio(s) encontrado(s)');
  });

  it('filtra pela busca informada na URL', () => {
    setState({
      data: [
        baseDeal(),
        baseDeal({ id: 'deal-2', deal_number: 7, title: 'Kit onboarding', client_company: 'Beta SA' }),
      ],
    });
    renderPage('/crm/negocios?q=onboarding');
    expect(screen.getByText('Kit onboarding')).toBeInTheDocument();
    expect(screen.queryByText('Brindes de fim de ano')).not.toBeInTheDocument();
  });

  it('mostra estado vazio de filtro quando nada casa', () => {
    setState({ data: [baseDeal()] });
    renderPage('/crm/negocios?etapa=lost');
    expect(screen.getByText('Nenhum negócio com esses filtros')).toBeInTheDocument();
  });

  it('abre o orçamento de origem ao clicar em Orçamento', () => {
    setState({ data: [baseDeal()] });
    renderPage();
    fireEvent.click(screen.getByRole('link', { name: /Orçamento/ }));
    expect(screen.getByTestId('quote-stub')).toBeInTheDocument();
  });

  it('abre o detalhe do negócio ao clicar no card', () => {
    setState({ data: [baseDeal()] });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Abrir negócio NEG-00042/ }));
    expect(screen.getByTestId('deal-detail-stub')).toBeInTheDocument();
  });

  it('dispara refetch ao clicar em Atualizar', () => {
    setState({ data: [baseDeal()] });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar negócios' }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
  });
});