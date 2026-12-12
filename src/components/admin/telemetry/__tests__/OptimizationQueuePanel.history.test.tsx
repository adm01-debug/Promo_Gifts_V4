/**
 * Histórico de execuções da fila de otimização (optimization_queue_runs) no OptimizationQueuePanel:
 * consulta só quando expandido, últimas 50 por created_at desc, join por queue_id ao título do item,
 * estados vazio e erro.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as QueueModule from '@/pages/admin/telemetry/useOptimizationQueue';
import { OptimizationQueuePanel } from '../OptimizationQueuePanel';

const limit = vi.fn();
const order = vi.fn(() => ({ limit }));
const select = vi.fn(() => ({ order }));
const from = vi.fn(() => ({ select }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => from(...(args as [])) },
}));

const auth = { rolesLoaded: true, isAdmin: true };
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));

vi.mock('@/pages/admin/telemetry/useOptimizationQueue', async (importOriginal) => {
  const actual = await importOriginal<typeof QueueModule>();
  return {
    ...actual,
    useOptimizationQueue: () => ({
      items: [
        {
          id: 'q1',
          title: 'Criar índice de produtos',
          description: null,
          category: 'performance',
          priority: 100,
          status: 'done',
          result: null,
          error: null,
          guardrail_status: 'ok',
          started_at: null,
          finished_at: null,
          created_at: '2026-12-09T10:00:00Z',
          updated_at: '2026-12-09T10:00:00Z',
        },
      ],
      isLoading: false,
      enqueue: vi.fn(),
      remove: vi.fn(),
      resetStuck: vi.fn(),
      startAuto: vi.fn(),
      stopAuto: vi.fn(),
      isExecuting: false,
      counts: { pending: 0, done: 1, blocked: 0, total: 1 },
      requeueLastBridgeFailure: vi.fn(),
      lastBridgeFailure: null,
    }),
  };
});

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OptimizationQueuePanel />
    </QueryClientProvider>,
  );
}

describe('OptimizationQueuePanel — histórico de execuções', () => {
  beforeEach(() => {
    limit.mockReset();
    order.mockClear();
    select.mockClear();
    from.mockClear();
    auth.rolesLoaded = true;
    auth.isAdmin = true;
  });

  it('não consulta o histórico enquanto a seção está fechada', () => {
    renderPanel();

    expect(screen.getByText('Histórico de execuções')).toBeInTheDocument();
    expect(from).not.toHaveBeenCalled();
  });

  it('ao expandir lista as execuções com o título do item e consulta as últimas 50', async () => {
    limit.mockResolvedValue({
      data: [
        {
          id: 'r1',
          queue_id: 'q1',
          status: 'done',
          notes: 'Executado automaticamente · guardrail=ok',
          guardrail_status: 'ok',
          duration_ms: 2400,
          executed_by: 'abcdef12-0000-0000-0000-000000000000',
          created_at: '2026-12-09T10:05:00Z',
        },
        {
          id: 'r2',
          queue_id: 'removido',
          status: 'blocked',
          notes: null,
          guardrail_status: 'regression',
          duration_ms: 350,
          executed_by: null,
          created_at: '2026-12-09T09:00:00Z',
        },
      ],
      error: null,
    });
    renderPanel();

    await userEvent.click(screen.getByRole('button', { name: /Histórico de execuções/ }));

    expect(await screen.findByText('Executado automaticamente · guardrail=ok')).toBeInTheDocument();
    expect(screen.getAllByText('Criar índice de produtos').length).toBeGreaterThan(1);
    expect(screen.getByText('Item removido da fila')).toBeInTheDocument();
    expect(screen.getByText('2.4s')).toBeInTheDocument();
    expect(screen.getByText('350ms')).toBeInTheDocument();
    expect(screen.getByText('abcdef12')).toBeInTheDocument();
    expect(from).toHaveBeenCalledWith('optimization_queue_runs');
    expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(limit).toHaveBeenCalledWith(50);
  });

  it('mostra o estado vazio quando não há execução registrada', async () => {
    limit.mockResolvedValue({ data: [], error: null });
    renderPanel();

    await userEvent.click(screen.getByRole('button', { name: /Histórico de execuções/ }));

    expect(await screen.findByText('Nenhuma execução registrada.')).toBeInTheDocument();
  });

  it('mostra o erro e permite tentar de novo', async () => {
    limit.mockResolvedValue({ data: null, error: { message: 'permission denied', code: '42501' } });
    renderPanel();

    await userEvent.click(screen.getByRole('button', { name: /Histórico de execuções/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
