import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const outbox = vi.fn();
const requeue = vi.fn();
const champions = vi.fn();
const spot = vi.fn();

vi.mock('@/hooks/admin/useWebhookOutbox', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useWebhookOutbox: (...a: unknown[]) => outbox(...a),
  useRequeueWebhookOutbox: () => requeue(),
}));
vi.mock('@/hooks/admin/useChampionsDeliveries', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useChampionsDeliveries: (...a: unknown[]) => champions(...a),
}));
vi.mock('@/hooks/admin/useSpotCustomizationStatus', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSpotCustomizationStatus: () => spot(),
}));

import { WebhookOutboxPanel } from '../WebhookOutboxPanel';
import { ChampionsDeliveriesPanel } from '../ChampionsDeliveriesPanel';
import { SpotCustomizationStatusCard } from '../SpotCustomizationStatusCard';

const q = (over: object) => ({
  data: undefined,
  isLoading: false,
  isError: false,
  isFetching: false,
  refetch: vi.fn(),
  ...over,
});

beforeEach(() => {
  requeue.mockReturnValue({ mutate: vi.fn(), isPending: false, variables: undefined });
});

describe('WebhookOutboxPanel', () => {
  it('vazio', () => {
    outbox.mockReturnValue(q({ data: { counts: {}, oldest_pending_at: null, items: [] } }));
    render(<WebhookOutboxPanel />);
    expect(screen.getByText('Nenhum evento na fila.')).toBeInTheDocument();
  });

  it('erro', () => {
    outbox.mockReturnValue(q({ isError: true }));
    render(<WebhookOutboxPanel />);
    expect(screen.getByText(/Não foi possível carregar a fila/)).toBeInTheDocument();
  });

  it('dead_letter mostra botão Reenfileirar; sent não', () => {
    const base = {
      attempts: 5,
      max_attempts: 5,
      error_message: 'boom',
      next_attempt_at: '2026-12-01T00:00:00Z',
      sent_at: null,
      created_at: '2026-12-01T00:00:00Z',
    };
    outbox.mockReturnValue(
      q({
        data: {
          counts: { dead_letter: 1, sent: 1 },
          oldest_pending_at: null,
          items: [
            { ...base, id: 'a', event: 'kit.shared', status: 'dead_letter' },
            { ...base, id: 'b', event: 'kit.shared', status: 'sent' },
          ],
        },
      }),
    );
    render(<WebhookOutboxPanel />);
    expect(screen.getAllByText('Reenfileirar')).toHaveLength(1);
    expect(screen.getAllByText('boom').length).toBeGreaterThan(0);
  });
});

describe('ChampionsDeliveriesPanel', () => {
  const stats = q({
    data: {
      total: 2,
      delivered: 2,
      failed: 0,
      timeouts: 0,
      pending: 0,
      successRatePct: 100,
      avgDurationMs: 120,
      maxDurationMs: 200,
    },
  });

  it('vazio', () => {
    champions.mockReturnValue({ list: q({ data: { rows: [], count: 0 } }), stats });
    render(
      <MemoryRouter>
        <ChampionsDeliveriesPanel />
      </MemoryRouter>,
    );
    expect(screen.getByText('Nenhuma entrega registrada.')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('linha com link para o orçamento e status', () => {
    champions.mockReturnValue({
      list: q({
        data: {
          count: 1,
          rows: [
            {
              id: '1',
              trigger_event: 'quote.approved',
              quote_id: 'q-1',
              quote_status: 'approved',
              delivery_status: 'delivered',
              http_status: 200,
              duration_ms: 90,
              error_message: null,
              fired_at: '2026-11-15T10:00:00Z',
            },
          ],
        },
      }),
      stats,
    });
    render(
      <MemoryRouter>
        <ChampionsDeliveriesPanel />
      </MemoryRouter>,
    );
    expect(screen.getByText('quote.approved')).toBeInTheDocument();
    expect(screen.getByText('Entregue')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'approved' })).toHaveAttribute(
      'href',
      '/orcamentos/q-1',
    );
  });
});

describe('SpotCustomizationStatusCard', () => {
  it('avisa quando o lote está parado', () => {
    spot.mockReturnValue(
      q({
        data: {
          raw_by_status: { processed: 327 },
          raw_last_updated_at: '2026-06-23T00:00:00Z',
          raw_age_days: 169,
          options_raw_count: 46582,
          options_raw_last_imported_at: '2026-06-23T00:00:00Z',
          prices_count: 100,
          prices_last_updated_at: '2026-06-23T00:00:00Z',
        },
      }),
    );
    render(<SpotCustomizationStatusCard />);
    expect(screen.getByText(/Último lote há 169 dias/)).toBeInTheDocument();
    expect(screen.getByText('processed: 327')).toBeInTheDocument();
  });

  it('erro', () => {
    spot.mockReturnValue(q({ isError: true }));
    render(<SpotCustomizationStatusCard />);
    expect(screen.getByText(/Não foi possível ler o estado/)).toBeInTheDocument();
  });
});
