import { render, screen, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  navigate: vi.fn(),
  demo: false,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/pages/trends/trends-mock', () => ({
  isDemoMode: () => mocks.demo,
  MOCK_UNMET_DEMAND: [{ term: 'ecobag algodão cru', count: 87, avgResults: 2 }],
}));

import { UnmetDemandCard } from '../UnmetDemandCard';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const PAYLOAD = {
  period_days: 30,
  generated_at: '2026-12-06T09:00:00+00:00',
  items: [
    {
      term: 'squeeze',
      searches: 6,
      zero_result_searches: 2,
      pct_zero: 33.3,
      db_fulltext_results: 240,
      db_sku_results: 0,
      diagnosis: 'false_zero',
      diagnosis_label: 'Produto existe no catálogo — verificar busca no frontend',
    },
    {
      term: 'academia | fitness',
      searches: 1,
      zero_result_searches: 1,
      pct_zero: 100,
      db_fulltext_results: 0,
      db_sku_results: 0,
      diagnosis: 'true_gap',
      diagnosis_label: 'Produto ausente — oportunidade de cadastro',
    },
  ],
};

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.navigate.mockReset();
  mocks.demo = false;
});

describe('UnmetDemandCard', () => {
  it('chama fn_get_repressed_demand com a janela da tela', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<UnmetDemandCard days={30} />, { wrapper });
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith('fn_get_repressed_demand', {
      p_days: 30,
      p_limit: 10,
    });
  });

  it('separa busca falhando de produto ausente', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<UnmetDemandCard days={30} />, { wrapper });
    await waitFor(() => expect(screen.getAllByTestId('demanda-reprimida-linha')).toHaveLength(2));

    expect(screen.getByText('busca falhando')).toBeInTheDocument();
    expect(screen.getByText('cadastrar')).toBeInTheDocument();
    // o termo com produto no catalogo mostra a contagem real, nao "sem produtos"
    expect(screen.getByText(/240 produto\(s\) no catálogo/)).toBeInTheDocument();
    expect(screen.getByText(/nenhum produto no catálogo/)).toBeInTheDocument();
  });

  it('avisa que ha venda perdida por falha de busca', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<UnmetDemandCard days={30} />, { wrapper });
    const aviso = await screen.findByTestId('demanda-reprimida-aviso-busca');
    expect(aviso.textContent).toContain('1 termo tem produto no catálogo');
  });

  it('soma as buscas perdidas, nao o total de buscas', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<UnmetDemandCard days={30} />, { wrapper });
    // 2 + 1 buscas sem resultado (e nao 6 + 1 buscas totais)
    expect(await screen.findByText('3 buscas perdidas')).toBeInTheDocument();
  });

  it('mostra estado de erro quando a RPC falha', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    render(<UnmetDemandCard days={30} />, { wrapper });
    expect(await screen.findByTestId('demanda-reprimida-error')).toBeInTheDocument();
  });

  it('trata payload de erro da propria funcao como erro', async () => {
    mocks.rpc.mockResolvedValue({
      data: { error: '42P01: relation does not exist', items: [] },
      error: null,
    });
    render(<UnmetDemandCard days={30} />, { wrapper });
    expect(await screen.findByTestId('demanda-reprimida-error')).toBeInTheDocument();
  });

  it('mostra vazio quando nao ha busca sem resultado', async () => {
    mocks.rpc.mockResolvedValue({ data: { period_days: 30, items: [] }, error: null });
    render(<UnmetDemandCard days={30} />, { wrapper });
    expect(await screen.findByText(/Nenhuma busca sem resultado registrada/)).toBeInTheDocument();
  });

  it('em modo demo nao chama a RPC', async () => {
    mocks.demo = true;
    render(<UnmetDemandCard days={30} />, { wrapper });
    expect(await screen.findByText('"ecobag algodão cru"')).toBeInTheDocument();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
