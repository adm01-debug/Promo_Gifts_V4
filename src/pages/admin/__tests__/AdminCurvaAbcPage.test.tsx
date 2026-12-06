/**
 * Testes — AdminCurvaAbcPage
 * Prova que a tela existe montada: cards A/B/C, tabela e seletor de metrica,
 * mais os estados de erro e vazio.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import AdminCurvaAbcPage from '@/pages/admin/AdminCurvaAbcPage';

const useAbcCurveMock = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/products/useAbcCurve', () => ({
  useAbcCurve: () => useAbcCurveMock(),
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

const DATA = {
  rows: [
    {
      rank_position: 1,
      product_id: 'p1',
      sku: '18645L',
      name: 'Copo térmico 500ml com abridor',
      metric_value: 3485760.08,
      percentage: 0.46,
      cumulative_percentage: 0.46,
      abc_class: 'A',
      stock_quantity: 177032,
      stock_value: 3485760.08,
    },
  ],
  totals: {
    A: { produtos: 1, valor: 3485760.08, share: 100 },
    B: { produtos: 0, valor: 0, share: 0 },
    C: { produtos: 0, valor: 0, share: 0 },
  },
  metricTotal: 3485760.08,
};

describe('AdminCurvaAbcPage', () => {
  it('monta cards A/B/C, tabela e seletor de metrica', () => {
    useAbcCurveMock.mockReturnValue({ data: DATA, isLoading: false, isError: false });
    render(<AdminCurvaAbcPage />);
    expect(screen.getByTestId('page-title-curva-abc')).toBeInTheDocument();
    expect(screen.getByTestId('abc-metric')).toBeInTheDocument();
    expect(screen.getByTestId('abc-class-A')).toHaveTextContent('1 produtos');
    expect(screen.getByTestId('abc-class-C')).toHaveTextContent('0 produtos');
    expect(screen.getByTestId('abc-row')).toHaveTextContent('18645L');
    expect(screen.getByTestId('abc-table')).toBeInTheDocument();
  });

  it('mostra o erro quando a RPC falha', () => {
    useAbcCurveMock.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    render(<AdminCurvaAbcPage />);
    expect(screen.getByTestId('abc-error')).toBeInTheDocument();
  });

  it('mostra o vazio quando a metrica nao tem dados', () => {
    useAbcCurveMock.mockReturnValue({
      data: { rows: [], totals: DATA.totals, metricTotal: 0 },
      isLoading: false,
      isError: false,
    });
    render(<AdminCurvaAbcPage />);
    expect(screen.getByTestId('abc-empty')).toBeInTheDocument();
  });

  it('mostra skeletons enquanto carrega', () => {
    useAbcCurveMock.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    render(<AdminCurvaAbcPage />);
    expect(screen.getByTestId('abc-loading')).toBeInTheDocument();
  });
});
