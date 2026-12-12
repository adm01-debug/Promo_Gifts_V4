import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
}));
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: rpc }));
vi.mock('sonner', () => ({ toast }));

import { CatalogAttributeBackfill } from '../CatalogAttributeBackfill';

function batch(processed: number, updated: number, nextCursor: string | null, dryRun: boolean) {
  return {
    data: {
      processed,
      updated,
      dry_run: dryRun,
      sample: [{ name: 'Garrafa 500 ml azul', colors: ['Azul'], capacity_ml: 500, weight_g: null }],
      next_cursor: nextCursor,
    },
    error: null,
  };
}

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CatalogAttributeBackfill />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('CatalogAttributeBackfill', () => {
  it('Aplicar começa desabilitado até simular', () => {
    renderIt();
    expect(screen.getByTestId('backfill-apply')).toBeDisabled();
  });

  it('fluxo simular -> confirmar -> aplicar por lotes', async () => {
    rpc
      .mockResolvedValueOnce(batch(100, 40, 'c1', true))
      .mockResolvedValueOnce(batch(100, 30, 'c1', false))
      .mockResolvedValueOnce(batch(20, 4, null, false));
    const user = userEvent.setup();
    renderIt();

    await user.click(screen.getByTestId('backfill-simulate'));
    expect(await screen.findByTestId('backfill-preview')).toHaveTextContent(
      '100 produtos analisados, 40 seriam completados',
    );
    expect(screen.getAllByTestId('backfill-sample')[0]).toHaveTextContent(
      'Garrafa 500 ml azul · cor: Azul · 500 ml',
    );

    await user.click(screen.getByTestId('backfill-apply'));
    // O diálogo de confirmação esconde o resto da tela: só o botão dele responde a 'Aplicar'.
    await user.click(await screen.findByRole('button', { name: 'Aplicar' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(toast.success.mock.calls[0][0]).toContain('34 produtos completados em 2 lotes');
  });

  it('simulação sem nada a preencher mostra o estado vazio e mantém Aplicar desabilitado', async () => {
    rpc.mockResolvedValueOnce(batch(100, 0, 'c1', true));
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByTestId('backfill-simulate'));
    expect(await screen.findByTestId('backfill-empty')).toBeInTheDocument();
    expect(screen.getByTestId('backfill-apply')).toBeDisabled();
  });

  it('erro de permissão na simulação aparece com botão de tentar de novo', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'forbidden: requires admin role' } });
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByTestId('backfill-simulate'));
    expect(await screen.findByTestId('backfill-error')).toHaveTextContent('forbidden');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
