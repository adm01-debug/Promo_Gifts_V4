import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const { pipelineMock, statsMock, suppliersMock } = vi.hoisted(() => ({
  pipelineMock: vi.fn(),
  statsMock: vi.fn(),
  suppliersMock: vi.fn(),
}));

vi.mock('@/hooks/admin/useSupplierPipelineHealth', () => ({
  useSupplierPipelineHealth: () => pipelineMock(),
}));
vi.mock('@/hooks/admin/useAutomationStats', () => ({
  useAutomationStats: (id: string) => statsMock(id),
}));
vi.mock('@/hooks/products/useSuppliers', () => ({ useSuppliers: () => suppliersMock() }));

import { AutomationStatsCard } from '../AutomationStatsCard';
import { SupplierPipelineCard } from '../SupplierPipelineCard';
import { parseSupplierPipelineHealth } from '@/lib/ops/supplier-pipeline-health';

const refetch = vi.fn();
const base = { isLoading: false, isError: false, error: null, refetch, isRefetching: false };

beforeEach(() => {
  pipelineMock.mockReset();
  statsMock.mockReset();
  suppliersMock.mockReset();
  suppliersMock.mockReturnValue({
    suppliers: [{ id: 's1', name: 'Asia Import', code: 'ASIA' }],
    isLoading: false,
  });
});

describe('SupplierPipelineCard', () => {
  it('loading', () => {
    pipelineMock.mockReturnValue({ ...base, isLoading: true, data: undefined });
    render(<SupplierPipelineCard />);
    expect(screen.getByText(/Saúde por fornecedor/)).toBeTruthy();
  });

  it('erro da RPC (ex.: sem papel dev)', () => {
    pipelineMock.mockReturnValue({
      ...base,
      isError: true,
      error: new Error('forbidden: requer papel dev'),
      data: undefined,
    });
    render(<SupplierPipelineCard />);
    expect(screen.getByText(/Falha ao ler a saúde da raspagem/)).toBeTruthy();
    expect(screen.getByText(/forbidden/)).toBeTruthy();
  });

  it('mostra avisos de cron/segredo e semáforo presente/ausente sem expor valor', () => {
    pipelineMock.mockReturnValue({
      ...base,
      data: parseSupplierPipelineHealth({
        xbz: {
          cron: { active: false, schedule: '1,31 1-8 * * *' },
          bronze: { total: 100, failed: 90, processed: 0, pct_done: 0 },
        },
        somarcas: {
          vault: { jina_api_key: 'ok', sm_session_cookie: 'faltando' },
          bronze: { total: 10, site_failed: 1, site_pending: 1, last_scraped_at: null },
          cron_jobs: [{ name: 'sm-site-scrape', active: true }],
        },
      }),
    });
    render(<SupplierPipelineCard />);
    expect(screen.getByText('O cron fn_xbz_site_tick está inativo.')).toBeTruthy();
    expect(screen.getByText(/jina_api_key: presente/)).toBeTruthy();
    expect(screen.getByText(/sm_session_cookie: ausente/)).toBeTruthy();
    expect(screen.queryByText(/faltando/)).toBeNull();
  });

  it('erro isolado de um fornecedor aparece no bloco dele', () => {
    pipelineMock.mockReturnValue({
      ...base,
      data: parseSupplierPipelineHealth({ xbz: { error: 'sem XBZ' }, somarcas: { vault: {} } }),
    });
    render(<SupplierPipelineCard />);
    expect(screen.getByText(/Não foi possível ler este fornecedor: sem XBZ/)).toBeTruthy();
  });
});

describe('AutomationStatsCard', () => {
  const stats = {
    totalProducts: 200,
    withCategory: 150,
    withoutCategory: 50,
    withSalePrice: 120,
    withoutSalePrice: 80,
    categoryAssignments: 310,
    materialLinks: 95,
    categoryPct: 75,
    salePricePct: 60,
  };

  it('loading, erro e vazio', () => {
    statsMock.mockReturnValue({ ...base, isLoading: true, data: undefined });
    const { unmount } = render(<AutomationStatsCard />);
    expect(screen.getByText(/Automação do catálogo por fornecedor/)).toBeTruthy();
    unmount();

    statsMock.mockReturnValue({ ...base, isError: true, error: new Error('x'), data: undefined });
    const second = render(<AutomationStatsCard />);
    expect(screen.getByText(/Falha na leitura das métricas de automação/)).toBeTruthy();
    second.unmount();

    statsMock.mockReturnValue({ ...base, data: { ...stats, totalProducts: 0 } });
    render(<AutomationStatsCard />);
    expect(screen.getByText('Nenhum produto para este fornecedor.')).toBeTruthy();
  });

  it('mostra percentuais e refaz a consulta ao trocar de fornecedor', () => {
    statsMock.mockReturnValue({ ...base, data: stats });
    render(<AutomationStatsCard />);
    expect(screen.getByText('75%')).toBeTruthy();
    expect(screen.getByText('60%')).toBeTruthy();
    expect(statsMock).toHaveBeenLastCalledWith('');

    fireEvent.change(screen.getByLabelText('Fornecedor'), { target: { value: 's1' } });
    expect(statsMock).toHaveBeenLastCalledWith('s1');
  });
});
