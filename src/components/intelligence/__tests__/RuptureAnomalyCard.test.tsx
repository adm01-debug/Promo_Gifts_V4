import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { RuptureAnomalyCard } from '../RuptureAnomalyCard';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  return createElement(QueryClientProvider, { client }, children);
}

const row = (i: number, supplier = 'Fornecedor A') => ({
  vss_id: `vss-${i}`,
  supplier_name: supplier,
  supplier_sku: `SKU-${i}`,
  nivel_alerta: 'CRÍTICO',
  velocity_trend: 3.2,
  ema_diaria: 12,
  stock_total: 40,
  cobertura_dias: 3.3,
  gap_unidades: 80,
  score_composto: 88,
  descricao_anomalia: 'SPIKE EXTREMO: demanda 3.2x acima da média',
});

beforeEach(() => {
  rpc.mockReset();
});

describe('RuptureAnomalyCard', () => {
  it('lista os 10 primeiros itens e informa o total', async () => {
    rpc.mockResolvedValue({ data: Array.from({ length: 12 }, (_, i) => row(i)), error: null });
    render(<RuptureAnomalyCard />, { wrapper });

    expect(await screen.findByText('SKU-0 · Fornecedor A')).toBeInTheDocument();
    expect(screen.getByText('Mostrando os 10 picos mais fortes de 12.')).toBeInTheDocument();
    expect(screen.queryByText('SKU-10 · Fornecedor A')).not.toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('fn_rupture_anomalia_report');
  });

  it('respeita o filtro de fornecedor da página', async () => {
    rpc.mockResolvedValue({ data: [row(1), row(2, 'Fornecedor B')], error: null });
    render(<RuptureAnomalyCard supplierName="Fornecedor B" />, { wrapper });

    expect(await screen.findByText('SKU-2 · Fornecedor B')).toBeInTheDocument();
    expect(screen.queryByText('SKU-1 · Fornecedor A')).not.toBeInTheDocument();
  });

  it('mostra o estado vazio', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    render(<RuptureAnomalyCard />, { wrapper });

    expect(await screen.findByText('Sem picos de demanda')).toBeInTheDocument();
  });

  it('mostra erro quando a consulta falha', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'falhou' } });
    render(<RuptureAnomalyCard />, { wrapper });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os picos de demanda.',
    );
  });
});
