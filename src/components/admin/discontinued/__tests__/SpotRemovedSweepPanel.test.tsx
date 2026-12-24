/**
 * SpotRemovedSweepPanel + useSpotRemovedSweep — fluxo "simular antes de aplicar" da varredura de
 * variantes SPOT removidas. As RPCs admin (20261209060001) são trocadas por respostas fixas.
 */
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => h.rpc(...args),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { sweepAbortMessage } from '@/hooks/admin/useSpotRemovedSweep';
import { SpotRemovedSweepPanel } from '../SpotRemovedSweepPanel';

const base = {
  aborted: false,
  reason: null,
  dry_run: true,
  known_active: 3665,
  seen: 3600,
  coverage: 0.9822,
  to_remove: 65,
  to_restore: 0,
  sample_remove: ['94754-105', '94755-105'],
  applied_remove: 0,
  applied_restore: 0,
  window_hours: 72,
  last_synced_at: '2026-12-09T05:40:00Z',
};

function setup(rpcs: Record<string, (args: unknown) => unknown>) {
  h.rpc.mockImplementation((fn: string, args: unknown) => {
    const impl = rpcs[fn];
    if (!impl) return Promise.resolve({ data: null, error: { message: `rpc inesperada ${fn}` } });
    return Promise.resolve(impl(args));
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return render(<SpotRemovedSweepPanel />, { wrapper });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('sweepAbortMessage', () => {
  it('explica cada motivo de aborto dizendo que nada foi alterado', () => {
    const r = { coverage: 0.42, seen: 1500, known_active: 3665 };
    expect(sweepAbortMessage({ ...r, reason: 'lista_vazia' })).toContain('Nada foi alterado');
    expect(sweepAbortMessage({ ...r, reason: 'cobertura_insuficiente' })).toContain('42%');
    expect(sweepAbortMessage({ ...r, reason: 'fornecedor_nao_encontrado' })).toContain(
      'Nada foi alterado',
    );
  });
});

describe('SpotRemovedSweepPanel', () => {
  it('lista vazia: mostra estado vazio e mantém Aplicar desabilitado', async () => {
    setup({ fn_admin_spot_removed_list: () => ({ data: { total: 0, items: [] }, error: null }) });
    expect(await screen.findByText('Nenhuma variante marcada como removida.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled();
  });

  it('erro na leitura mostra mensagem e Tentar de novo', async () => {
    setup({
      fn_admin_spot_removed_list: () => ({
        data: null,
        error: { message: 'forbidden: requer papel admin ou superior' },
      }),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('forbidden');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('simula (dry-run), mostra contagem e libera Aplicar; aplicar chama a RPC com p_dry_run=false', async () => {
    const sweep = vi.fn((args: unknown) => {
      const a = args as { p_dry_run: boolean };
      return a.p_dry_run
        ? { data: base, error: null }
        : { data: { ...base, dry_run: false, applied_remove: 65 }, error: null };
    });
    setup({
      fn_admin_spot_removed_list: () => ({ data: { total: 0, items: [] }, error: null }),
      fn_admin_spot_removed_sweep: sweep,
    });
    await screen.findByText('Nenhuma variante marcada como removida.');

    fireEvent.click(screen.getByRole('button', { name: /Simular varredura/ }));
    const box = await screen.findByTestId('spot-sweep-simulation');
    expect(box).toHaveTextContent('65');
    expect(box).toHaveTextContent('94754-105');
    expect(sweep).toHaveBeenCalledWith({ p_dry_run: true, p_window_hours: 72 });

    const apply = screen.getByRole('button', { name: 'Aplicar' });
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply);
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    await waitFor(() =>
      expect(sweep).toHaveBeenCalledWith({ p_dry_run: false, p_window_hours: 72 }),
    );
  });

  it('simulação abortada (sync parada) mostra o motivo e NÃO libera Aplicar', async () => {
    setup({
      fn_admin_spot_removed_list: () => ({ data: { total: 0, items: [] }, error: null }),
      fn_admin_spot_removed_sweep: () => ({
        data: {
          ...base,
          aborted: true,
          reason: 'cobertura_insuficiente',
          seen: 0,
          coverage: 0,
          to_remove: 3665,
        },
        error: null,
      }),
    });
    await screen.findByText('Nenhuma variante marcada como removida.');
    fireEvent.click(screen.getByRole('button', { name: /Simular varredura/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi alterado');
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled();
  });

  it('lista removidos e Reverter chama a RPC com o id do item', async () => {
    const revertRpc = vi.fn(() => ({ data: 1, error: null }));
    setup({
      fn_admin_spot_removed_list: () => ({
        data: {
          total: 1,
          items: [
            {
              id: 'src-1',
              supplier_sku: '94754-105',
              removed_at: '2026-12-09T10:00:00Z',
              last_synced_at: null,
              variant_sku: 'CAN-01',
              product_id: 'p1',
              product_name: 'Caneta Spot',
            },
          ],
        },
        error: null,
      }),
      fn_admin_spot_removed_revert: revertRpc,
    });
    expect(await screen.findByText('Caneta Spot')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reverter/ }));
    await waitFor(() => expect(revertRpc).toHaveBeenCalledWith({ p_source_ids: ['src-1'] }));
  });
});
