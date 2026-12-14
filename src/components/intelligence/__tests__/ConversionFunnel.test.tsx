import { render, screen, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  demo: false,
  auth: { rolesLoaded: true, user: { id: 'user-1' } as { id: string } | null, isSupervisorOrAbove: false },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@/pages/trends/trends-mock', () => ({
  isDemoMode: () => mocks.demo,
  MOCK_FUNNEL: { views: 1000, quotes: 100, orders: 10 },
}));

import { ConversionFunnel } from '../ConversionFunnel';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const PAYLOAD = {
  period_days: 30,
  generated_at: '2026-12-09T12:00:00+00:00',
  funnel: [
    {
      step: 1,
      label: 'Buscas',
      value: 400,
      prev_value: 320,
      growth_pct: 25,
      conversion_from_prev: null,
    },
    {
      step: 2,
      label: 'Visualizações',
      value: 1200,
      prev_value: 1500,
      growth_pct: -20,
      conversion_from_prev: 300,
      unique_products: 340,
    },
    {
      step: 3,
      label: 'Orçamentos',
      value: 40,
      prev_value: 0,
      growth_pct: null,
      conversion_from_prev: 11.8,
    },
    {
      step: 4,
      label: 'Pedidos',
      value: 10,
      prev_value: null,
      growth_pct: null,
      conversion_from_prev: 25,
    },
  ],
};

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.demo = false;
  mocks.auth = { rolesLoaded: true, user: { id: 'user-1' }, isSupervisorOrAbove: false };
});

describe('ConversionFunnel', () => {
  it('mostra o skeleton enquanto a RPC não responde', () => {
    mocks.rpc.mockReturnValue(new Promise(() => {}));
    render(<ConversionFunnel days={30} />, { wrapper });
    expect(screen.getByTestId('funil-loading')).toBeInTheDocument();
  });

  it('gestor/admin chama a RPC sem p_user_id (equipe inteira)', async () => {
    mocks.auth = { rolesLoaded: true, user: { id: 'adm-1' }, isSupervisorOrAbove: true };
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<ConversionFunnel days={30} />, { wrapper });
    await screen.findByTestId('funil-stages');
    expect(mocks.rpc).toHaveBeenCalledWith('fn_get_conversion_funnel', { p_days: 30 });
  });

  it('vendedor chama a RPC com o próprio id', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<ConversionFunnel days={7} />, { wrapper });
    await screen.findByTestId('funil-stages');
    expect(mocks.rpc).toHaveBeenCalledWith('fn_get_conversion_funnel', {
      p_days: 7,
      p_user_id: 'user-1',
    });
  });

  it('não chama a RPC antes dos papéis carregarem', () => {
    mocks.auth = { rolesLoaded: false, user: { id: 'user-1' }, isSupervisorOrAbove: false };
    render(<ConversionFunnel days={30} />, { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('mostra contagens, crescimento e taxa por etapa vindos do banco', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<ConversionFunnel days={30} />, { wrapper });
    await screen.findByTestId('funil-stages');

    expect(screen.getByText('400')).toBeInTheDocument();
    expect(screen.getByText('1.200')).toBeInTheDocument();
    expect(screen.getByTestId('funil-crescimento-searches').textContent).toContain('+25%');
    expect(screen.getByTestId('funil-crescimento-views').textContent).toContain('-20%');
    expect(screen.getByTestId('funil-conversao-quotes').textContent).toContain(
      '11,8% de orçamentos por produto visto',
    );
    expect(screen.getByTestId('funil-produtos-unicos').textContent).toContain('340');
  });

  it('não mostra badge de crescimento quando o período anterior é 0 (growth_pct nulo)', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<ConversionFunnel days={30} />, { wrapper });
    await screen.findByTestId('funil-stages');
    expect(screen.queryByTestId('funil-crescimento-quotes')).not.toBeInTheDocument();
    expect(screen.queryByTestId('funil-crescimento-orders')).not.toBeInTheDocument();
  });

  it('mostra estado de erro quando a RPC falha', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    render(<ConversionFunnel days={30} />, { wrapper });
    expect(await screen.findByTestId('funil-error')).toBeInTheDocument();
  });

  it('trata o retorno { error } da própria função como erro, não como zeros', async () => {
    mocks.rpc.mockResolvedValue({ data: { error: 'Acesso negado', funnel: [] }, error: null });
    render(<ConversionFunnel days={30} />, { wrapper });
    expect(await screen.findByTestId('funil-error')).toBeInTheDocument();
    expect(screen.queryByTestId('funil-stages')).not.toBeInTheDocument();
  });

  it('mostra vazio quando todas as etapas são 0', async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        funnel: [1, 2, 3, 4].map((step) => ({
          step,
          value: 0,
          prev_value: 0,
          growth_pct: null,
          conversion_from_prev: null,
        })),
      },
      error: null,
    });
    render(<ConversionFunnel days={30} />, { wrapper });
    expect(await screen.findByTestId('funil-empty')).toBeInTheDocument();
    expect(screen.getByText('Sem dados no período')).toBeInTheDocument();
  });

  it('modo demo não chama a RPC', async () => {
    mocks.demo = true;
    render(<ConversionFunnel days={30} />, { wrapper });
    await waitFor(() => expect(screen.getByTestId('funil-stages')).toBeInTheDocument());
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
