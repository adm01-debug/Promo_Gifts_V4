import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));

import { NavigationPatternsCard } from '../NavigationPatternsCard';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const PAYLOAD = {
  period_days: 30,
  generated_at: '2026-12-09T12:00:00+00:00',
  total_events: 250,
  top_sources: [
    { path: '/produtos', hits: 120 },
    { path: '/produto/abc', hits: 40 },
  ],
  top_buttons: [
    { button: 'Início', hits: 180 },
    { button: 'Teletransporte', hits: 70 },
  ],
  product_navigation: {
    exits_from_product_pages: 40,
    returned_to_home: 12,
    exits_from_quote_creation: 7,
  },
};

beforeEach(() => {
  mocks.rpc.mockReset();
});

describe('NavigationPatternsCard', () => {
  it('mostra o skeleton enquanto carrega', () => {
    mocks.rpc.mockReturnValue(new Promise(() => {}));
    render(<NavigationPatternsCard />, { wrapper });
    expect(screen.getByTestId('navigation-patterns-loading')).toBeInTheDocument();
  });

  it('chama fn_get_navigation_patterns com 30 dias e troca o período', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<NavigationPatternsCard />, { wrapper });
    await waitFor(() =>
      expect(mocks.rpc).toHaveBeenCalledWith('fn_get_navigation_patterns', { p_days: 30 }),
    );

    fireEvent.click(screen.getByRole('button', { name: '90d' }));
    await waitFor(() =>
      expect(mocks.rpc).toHaveBeenCalledWith('fn_get_navigation_patterns', { p_days: 90 }),
    );
  });

  it('renderiza origens, botões e saídas de produto/orçamento', async () => {
    mocks.rpc.mockResolvedValue({ data: PAYLOAD, error: null });
    render(<NavigationPatternsCard />, { wrapper });
    await screen.findByTestId('navigation-top-sources');

    expect(screen.getByText('/produtos')).toBeInTheDocument();
    expect(screen.getByText('Teletransporte')).toBeInTheDocument();
    expect(screen.getByTestId('navigation-exits-product').textContent).toContain('40');
    expect(screen.getByTestId('navigation-returned-home').textContent).toContain('12');
    expect(screen.getByTestId('navigation-exits-quote').textContent).toContain('7');
    expect(screen.getByTestId('navigation-patterns-total').textContent).toContain('250');
    expect(screen.queryByTestId('navigation-patterns-low')).not.toBeInTheDocument();
  });

  it('avisa da instrumentação limitada quando há poucos eventos, sem esconder os dados', async () => {
    mocks.rpc.mockResolvedValue({
      data: { ...PAYLOAD, total_events: 3, top_sources: null, top_buttons: null },
      error: null,
    });
    render(<NavigationPatternsCard />, { wrapper });
    const aviso = await screen.findByTestId('navigation-patterns-low');
    expect(aviso.textContent).toContain('Poucos eventos');
    expect(aviso.textContent).toContain('Só 2 botões gravam navegação');
    expect(screen.getByText('Sem telas de origem registradas.')).toBeInTheDocument();
  });

  it('mostra vazio (sem tabelas) quando total_events é 0', async () => {
    mocks.rpc.mockResolvedValue({
      data: { ...PAYLOAD, total_events: 0, top_sources: null, top_buttons: null },
      error: null,
    });
    render(<NavigationPatternsCard />, { wrapper });
    const aviso = await screen.findByTestId('navigation-patterns-low');
    expect(aviso.textContent).toContain('Nenhum evento de navegação');
    expect(screen.queryByTestId('navigation-top-sources')).not.toBeInTheDocument();
  });

  it('mostra erro quando a RPC falha', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    render(<NavigationPatternsCard />, { wrapper });
    expect(await screen.findByTestId('navigation-patterns-error')).toBeInTheDocument();
  });

  it('trata o retorno { error } da função como erro', async () => {
    mocks.rpc.mockResolvedValue({ data: { error: 'Acesso negado' }, error: null });
    render(<NavigationPatternsCard />, { wrapper });
    expect(await screen.findByTestId('navigation-patterns-error')).toBeInTheDocument();
    expect(screen.queryByTestId('navigation-patterns-total')).not.toBeInTheDocument();
  });
});
