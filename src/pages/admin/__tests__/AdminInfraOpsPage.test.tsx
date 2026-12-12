import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseOpsInfraTelemetry } from '@/lib/ops/infra-telemetry';

const mockTelemetry = vi.fn();
vi.mock('@/hooks/admin/useOpsInfraTelemetry', () => ({
  useOpsInfraTelemetry: () => mockTelemetry(),
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
// Estas duas secoes entraram na pagina depois deste teste e usam useQuery
// (ConnectionHealthCard em f7b7d9d142/#4933; ReprocessCatalogSection via
// useReprocessSuppliers). Sem mock, o render() sem QueryClientProvider quebra.
// Cada uma tem cobertura propria: ops-cards.test.tsx e
// ReprocessCatalogSection.test.tsx. Este arquivo cobre tuplas mortas e retencao.
vi.mock('@/components/admin/ops/ConnectionHealthCard', () => ({
  ConnectionHealthCard: () => null,
}));
vi.mock('@/components/admin/infra-ops/ReprocessCatalogSection', () => ({
  ReprocessCatalogSection: () => null,
}));
vi.mock('@/components/admin/infra-ops/InfraOpsDiagnostics', () => ({
  InfraOpsDiagnostics: () => null,
}));

import AdminInfraOpsPage from '../AdminInfraOpsPage';

const state = (payload: unknown) => ({
  data: parseOpsInfraTelemetry(payload),
  isLoading: false,
  error: null,
  refetch: vi.fn().mockResolvedValue(undefined),
});

/** Formato de fn_dev_ops_infra_telemetry em 2026-12-09 (doufsxqlfjyuvxuezpln). */
const payload = {
  window_days: 30,
  captured_at: { table_size: null, pgss: null, wraparound: null },
  dead_tuples: [
    {
      tabela: 'stock_daily_summary',
      n_live_tup: 62776,
      n_dead_tup: 8216,
      last_autovacuum: null,
      last_vacuum: null,
    },
    {
      tabela: 'stock_snapshots',
      n_live_tup: 100,
      n_dead_tup: 300,
      last_autovacuum: '2026-12-09T03:12:28Z',
      last_vacuum: null,
    },
  ],
  retention: [
    {
      tabela: 'frontend_telemetry',
      janela: '30 dias',
      job: null,
      registros: 143149,
      mais_antigo: '2026-05-21T20:35:50Z',
      vencidos: 130000,
      agenda: null,
      ativo: null,
      ultima_execucao: null,
      ultimo_status: null,
    },
    {
      tabela: 'request_rate_limits',
      janela: '24 horas',
      job: 'cleanup-request-rate-limits',
      registros: 120,
      mais_antigo: '2026-12-09T10:00:00Z',
      vencidos: 0,
      agenda: '23 * * * *',
      ativo: true,
      ultima_execucao: '2026-12-09T11:23:01Z',
      ultimo_status: 'succeeded',
    },
  ],
};

beforeEach(() => mockTelemetry.mockReset());

describe('AdminInfraOpsPage — tuplas mortas e retenção', () => {
  it('lista as tabelas com % de mortas e estado, mesmo sem séries de ops.*', () => {
    mockTelemetry.mockReturnValue(state(payload));
    render(<AdminInfraOpsPage />);
    expect(screen.getByText('Nenhuma captura na janela de 30 dias.')).toBeInTheDocument();
    const table = screen.getByTestId('dead-tuples-table');
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('stock_daily_summary');
    expect(rows[1]).toHaveTextContent('11.57%');
    expect(rows[1]).toHaveTextContent('ok');
    expect(rows[2]).toHaveTextContent('75%');
    expect(rows[2]).toHaveTextContent('crítico');
  });

  it('retenção: job ausente aparece como não agendado e crítico; job ativo mostra agenda', () => {
    mockTelemetry.mockReturnValue(state(payload));
    render(<AdminInfraOpsPage />);
    const rows = within(screen.getByTestId('retention-table')).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('frontend_telemetry');
    expect(rows[1]).toHaveTextContent('143.149');
    expect(rows[1]).toHaveTextContent('130.000');
    expect(rows[1]).toHaveTextContent('não agendado');
    expect(rows[1]).toHaveTextContent('crítico');
    expect(rows[2]).toHaveTextContent('cleanup-request-rate-limits (23 * * * *)');
    expect(rows[2]).toHaveTextContent('ok');
  });

  it('RPC anterior à migration: cards mostram o estado vazio, sem quebrar', () => {
    mockTelemetry.mockReturnValue(state({ window_days: 30 }));
    render(<AdminInfraOpsPage />);
    expect(
      screen.getByText('Sem estatística de tuplas mortas (a RPC ainda não devolve dead_tuples).'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Sem dados de retenção (a RPC ainda não devolve retention).'),
    ).toBeInTheDocument();
  });

  it('erro: mostra a falha e não renderiza os cards novos', () => {
    mockTelemetry.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('forbidden: requer papel dev'),
      refetch: vi.fn().mockResolvedValue(undefined),
    });
    render(<AdminInfraOpsPage />);
    expect(
      screen.getByText('Não foi possível carregar a telemetria do banco.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('dead-tuples-table')).not.toBeInTheDocument();
  });
});
