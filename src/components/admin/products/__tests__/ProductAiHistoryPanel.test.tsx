import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProductAiHistoryPanel } from '../ProductAiHistoryPanel';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));

const V2 = {
  version: 2,
  ai_title: 'Garrafa térmica 500 ml',
  ai_description: 'Mantém a bebida gelada por 24 horas.',
  model: 'gemini-2.5-flash',
  tokens_used: 812,
  generated_at: '2026-12-01T12:00:00Z',
};
const V1 = {
  version: 1,
  ai_title: 'Garrafa 500 ml',
  ai_description: 'Garrafa em aço inox.',
  model: 'gemini-2.5-flash',
  tokens_used: 640,
  generated_at: '2026-11-20T09:30:00Z',
};

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ProductAiHistoryPanel productId="prod-1" />
    </QueryClientProvider>,
  );
}

describe('ProductAiHistoryPanel', () => {
  beforeEach(() => h.rpc.mockReset());

  it('mostra skeleton enquanto carrega', async () => {
    let release: (v: unknown) => void = () => {};
    h.rpc.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    renderPanel();
    expect(screen.getByTestId('ai-history-loading')).toBeInTheDocument();
    release({ data: [], error: null });
    await waitFor(() => expect(screen.getByTestId('ai-history-empty')).toBeInTheDocument());
  });

  it('mostra o vazio quando nao ha versoes', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    renderPanel();
    await waitFor(() =>
      expect(
        screen.getByText('Este produto ainda não tem versões geradas por IA.'),
      ).toBeInTheDocument(),
    );
    expect(h.rpc).toHaveBeenCalledWith('get_product_ai_history', { p_product_id: 'prod-1' });
    expect(screen.queryByTestId('ai-compare')).not.toBeInTheDocument();
  });

  it('mostra o erro com opcao de tentar de novo', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    renderPanel();
    await waitFor(() => expect(screen.getByTestId('ai-history-error')).toBeInTheDocument());
    h.rpc.mockResolvedValue({ data: [V1], error: null });
    await userEvent.setup().click(screen.getByText('Tentar de novo'));
    await waitFor(() => expect(screen.getByTestId('ai-history-list')).toBeInTheDocument());
  });

  it('lista as versoes e mostra o texto ao abrir', async () => {
    h.rpc.mockResolvedValue({ data: [V2, V1], error: null });
    renderPanel();
    await waitFor(() => expect(screen.getByTestId('ai-history-list')).toBeInTheDocument());
    expect(screen.getByText('v2')).toBeInTheDocument();
    expect(screen.getByText('812 tokens')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByText('v1'));
    expect(await screen.findByText('Garrafa em aço inox.')).toBeInTheDocument();
  });

  it('nao oferece comparacao com uma versao so', async () => {
    h.rpc.mockResolvedValue({ data: [V1], error: null });
    renderPanel();
    await waitFor(() => expect(screen.getByTestId('ai-history-list')).toBeInTheDocument());
    expect(screen.queryByTestId('ai-compare')).not.toBeInTheDocument();
  });

  it('oferece a comparacao com duas ou mais versoes', async () => {
    h.rpc.mockResolvedValue({ data: [V2, V1], error: null });
    renderPanel();
    await waitFor(() => expect(screen.getByTestId('ai-compare')).toBeInTheDocument());
    expect(screen.getByLabelText('Versão A')).toBeInTheDocument();
    expect(screen.getByLabelText('Versão B')).toBeInTheDocument();
  });
});
