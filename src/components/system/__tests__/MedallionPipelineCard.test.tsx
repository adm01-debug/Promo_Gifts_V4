import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MedallionHealth } from '@/hooks/admin/useMedallionHealth';

const mockHealth = vi.fn();
vi.mock('@/hooks/admin/useMedallionHealth', () => ({
  useMedallionHealth: () => mockHealth(),
}));

import { MedallionPipelineCard } from '../MedallionPipelineCard';

const base: MedallionHealth = {
  coverage: [],
  progress: [],
  regressions: [],
  history: [],
};

const state = (data: MedallionHealth) => ({
  data,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  isRefetching: false,
});

beforeEach(() => mockHealth.mockReset());

describe('MedallionPipelineCard — quedas de cobertura', () => {
  it('sem quedas: selo verde e mensagem de vazio', () => {
    mockHealth.mockReturnValue(state(base));
    render(<MedallionPipelineCard />);
    expect(screen.getByText('Quedas de cobertura (últimos 7 dias)')).toBeInTheDocument();
    expect(screen.getByText('sem quedas')).toBeInTheDocument();
    expect(
      screen.getByText('Nenhuma queda acima de 2 pontos em relação ao máximo dos últimos 7 dias.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('medallion-regressions-table')).not.toBeInTheDocument();
  });

  it('com quedas: lista fornecedor/camada/métrica e marca vermelho acima de 5 pontos', () => {
    mockHealth.mockReturnValue(
      state({
        ...base,
        regressions: [
          {
            fornecedor: 'XBZ',
            camada: 'ouro',
            metrica: 'ncm',
            maximo_7d: 99,
            atual: 90,
            queda_pp: 9,
          },
          {
            fornecedor: 'Spot',
            camada: 'prata',
            metrica: 'tags',
            maximo_7d: 80,
            atual: 77,
            queda_pp: 3,
          },
        ],
      }),
    );
    const { container } = render(<MedallionPipelineCard />);
    expect(screen.getByText('2 quedas')).toBeInTheDocument();
    expect(screen.getByText('-9.0 pp')).toBeInTheDocument();
    const severities = Array.from(container.querySelectorAll('tr[data-severity]')).map((tr) =>
      tr.getAttribute('data-severity'),
    );
    expect(severities).toEqual(['critical', 'warn']);
  });

  it('sem histórico: explica que as fotos diárias ainda não existem', () => {
    mockHealth.mockReturnValue(state(base));
    render(<MedallionPipelineCard />);
    expect(screen.getByText(/Ainda sem fotos diárias de cobertura/)).toBeInTheDocument();
    expect(screen.queryByTestId('medallion-trend-chart')).not.toBeInTheDocument();
  });

  it('com histórico: mostra o gráfico de 30 dias', () => {
    mockHealth.mockReturnValue(
      state({
        ...base,
        history: [
          { dia: '2026-12-08', camada: 'ouro', cobertura_media: 91 },
          { dia: '2026-12-09', camada: 'ouro', cobertura_media: 92 },
        ],
      }),
    );
    render(<MedallionPipelineCard />);
    expect(screen.getByTestId('medallion-trend-chart')).toBeInTheDocument();
  });

  it('erro: mostra a mensagem e nenhum bloco de quedas', () => {
    mockHealth.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('forbidden: requer papel dev'),
      refetch: vi.fn(),
      isRefetching: false,
    });
    render(<MedallionPipelineCard />);
    expect(screen.getByText(/forbidden: requer papel dev/)).toBeInTheDocument();
    expect(screen.queryByText('Quedas de cobertura (últimos 7 dias)')).not.toBeInTheDocument();
  });
});
