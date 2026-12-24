import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CapacityRow } from '@/lib/ops/capacity-forecast';

const mockForecast = vi.fn();
vi.mock('@/hooks/admin/useCapacityForecast', () => ({
  useCapacityForecast: () => mockForecast(),
}));

import { CapacityForecastCard } from '../CapacityForecastCard';

const rows: CapacityRow[] = [
  {
    metric: 'products',
    current_value: 8481,
    growth_per_day: 5.33,
    projected_value: 8961,
    projection_date: '2027-03-09',
    status: '✅ OK',
  },
  {
    metric: 'product_variants',
    current_value: 21178,
    growth_per_day: 13.7,
    projected_value: 600000,
    projection_date: '2027-03-09',
    status: '⚠️ Considere particionamento',
  },
  {
    metric: 'database_size_mb',
    current_value: 5671,
    growth_per_day: 0,
    projected_value: 0,
    projection_date: '2026-12-09',
    status: '💾 5671 MB',
  },
];

const ok = (data: CapacityRow[]) => ({
  data,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn().mockResolvedValue(undefined),
  isRefetching: false,
});

beforeEach(() => mockForecast.mockReset());

describe('CapacityForecastCard', () => {
  it('mostra o tamanho do banco e a tabela de projeção sem a linha de tamanho', () => {
    mockForecast.mockReturnValue(ok(rows));
    render(<CapacityForecastCard />);
    expect(screen.getByTestId('capacity-db-size')).toHaveTextContent('5.671 MB');
    const table = screen.getByTestId('capacity-table');
    expect(table).toHaveTextContent('Produtos');
    expect(table).toHaveTextContent('8.481');
    expect(table).toHaveTextContent('+5,3');
    expect(table).toHaveTextContent('Considere particionamento');
    expect(table).not.toHaveTextContent('Tamanho do banco');
  });

  it('carregando: mostra aviso e nenhuma tabela', () => {
    mockForecast.mockReturnValue({ ...ok([]), data: undefined, isLoading: true });
    render(<CapacityForecastCard />);
    expect(screen.getByText('Carregando previsão de capacidade...')).toBeInTheDocument();
    expect(screen.queryByTestId('capacity-table')).not.toBeInTheDocument();
  });

  it('erro: mostra o alerta com a mensagem', () => {
    mockForecast.mockReturnValue({
      ...ok([]),
      data: undefined,
      isError: true,
      error: new Error('permission denied'),
    });
    render(<CapacityForecastCard />);
    expect(screen.getByRole('alert')).toHaveTextContent('permission denied');
  });

  it('vazio: avisa que nenhuma métrica foi devolvida', () => {
    mockForecast.mockReturnValue(ok([]));
    render(<CapacityForecastCard />);
    expect(
      screen.getByText('A previsão de capacidade não devolveu nenhuma métrica.'),
    ).toBeInTheDocument();
  });
});
