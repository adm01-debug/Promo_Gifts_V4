import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useIndexUsageReport = vi.fn();
const useIngestionHealth = vi.fn();

vi.mock('@/hooks/admin/useIndexUsageReport', () => ({
  useIndexUsageReport: (...a: unknown[]) => useIndexUsageReport(...a),
}));
vi.mock('@/hooks/admin/useIngestionHealth', () => ({
  useIngestionHealth: () => useIngestionHealth(),
}));

import { IndexUsageSection, IngestionHealthSection } from '../InfraOpsDiagnostics';

const idle = { isLoading: false, error: null, refetch: vi.fn().mockResolvedValue(undefined) };

describe('IngestionHealthSection', () => {
  beforeEach(() => {
    useIngestionHealth.mockReset();
  });

  it('mostra carregando', () => {
    useIngestionHealth.mockReturnValue({ ...idle, isLoading: true, data: undefined });
    render(<IngestionHealthSection />);
    expect(screen.getByText(/Carregando esteira/)).toBeTruthy();
  });

  it('mostra erro com botão de tentar de novo', () => {
    const refetch = vi.fn().mockResolvedValue(undefined);
    useIngestionHealth.mockReturnValue({
      ...idle,
      refetch,
      error: new Error('forbidden: requer papel dev'),
      data: undefined,
    });
    render(<IngestionHealthSection />);
    expect(screen.getByRole('alert').textContent).toContain('forbidden');
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(refetch).toHaveBeenCalled();
  });

  it('mostra estado vazio', () => {
    useIngestionHealth.mockReturnValue({
      ...idle,
      data: { checked_at: null, corridas_24h: 0, falhas_24h: 0, por_fornecedor_feed: [] },
    });
    render(<IngestionHealthSection />);
    expect(screen.getByText('Nenhuma corrida registrada.')).toBeTruthy();
  });

  it('lista fornecedor/feed com estado crítico para run antigo', () => {
    useIngestionHealth.mockReturnValue({
      ...idle,
      data: {
        checked_at: '2026-12-09T09:15:17Z',
        corridas_24h: 0,
        falhas_24h: 0,
        por_fornecedor_feed: [
          {
            supplier_code: 'STRICKER',
            feed: 'stock',
            ultimo_status: 'ok',
            ultimo_run: '2026-06-23T07:00:25Z',
            idade_horas: 4058.25,
            fetched: 3546,
            upserted: 3546,
            errors: 0,
          },
        ],
      },
    });
    render(<IngestionHealthSection />);
    expect(screen.getByText('STRICKER')).toBeTruthy();
    expect(screen.getByText('169 d')).toBeTruthy();
    expect(screen.getByText('ok').className).toContain('bg-red-100');
  });
});

describe('IndexUsageSection', () => {
  beforeEach(() => {
    useIndexUsageReport.mockReset();
  });

  it('mostra vazio quando nenhum índice é marcado AVALIAR', () => {
    useIndexUsageReport.mockReturnValue({ ...idle, data: [] });
    render(<IndexUsageSection />);
    expect(screen.getByText('Nenhum índice marcado para avaliação.')).toBeTruthy();
    expect(screen.getByText(/nada é apagado automaticamente/)).toBeTruthy();
  });

  it('lista índices com badge de atenção e alterna o filtro', () => {
    useIndexUsageReport.mockReturnValue({
      ...idle,
      data: [
        {
          tabela: 'public.products',
          indice: 'idx_products_color_swatches_gin',
          tamanho: '13 MB',
          scans: 0,
          tipo: 'GIN',
          recomendacao: 'AVALIAR: sem uso e >1MB (mas verifique FK)',
        },
      ],
    });
    render(<IndexUsageSection />);
    expect(useIndexUsageReport).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('idx_products_color_swatches_gin')).toBeTruthy();
    expect(screen.getByText(/AVALIAR: sem uso/).className).toContain('bg-amber-100');

    fireEvent.click(screen.getByRole('checkbox'));
    expect(useIndexUsageReport).toHaveBeenLastCalledWith(false);
  });

  it('mostra erro', () => {
    useIndexUsageReport.mockReturnValue({ ...idle, error: new Error('boom'), data: undefined });
    render(<IndexUsageSection />);
    expect(screen.getByRole('alert').textContent).toContain('boom');
  });
});
