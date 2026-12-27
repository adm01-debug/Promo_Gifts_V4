import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RupturePanelEma } from '../RupturePanelEma';

const state = vi.hoisted(() => ({ alerts: [] as unknown[], supervisor: false }));

vi.mock('@/lib/feature-flags', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isSupervisorOrAbove: state.supervisor }),
}));
vi.mock('@/hooks/stock/useRuptureAlerts', () => ({
  useRuptureAlerts: () => ({ alerts: state.alerts, isLoading: false, error: null }),
}));
vi.mock('@/hooks/stock/useRuptureKpiSummary', () => ({
  useRuptureKpiSummary: () => ({ data: undefined, isLoading: false }),
}));
vi.mock('@/hooks/stock/useSupplierRiskBreakdown', () => ({
  useSupplierRiskBreakdown: () => ({ data: undefined }),
}));
vi.mock('../RuptureSparkline', () => ({ RuptureSparkline: () => null }));
vi.mock('@/components/inventory/PurchaseOrderModal', () => ({ PurchaseOrderModal: () => null }));
vi.mock('@/hooks/stock/stockFetcher', () => ({
  fetchAndProcessStockData: async () => ({
    productStocks: [
      {
        productName: 'Squeeze Azul',
        variants: [
          { variantId: 'v1', colorName: 'Azul', futureStockDate: '2027-01-15', futureStock: 300 },
        ],
      },
    ],
  }),
}));

function montar() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RupturePanelEma />
    </QueryClientProvider>,
  );
}

describe('painel de risco para o vendedor', () => {
  beforeEach(() => {
    state.alerts = [];
    state.supervisor = false;
  });

  it('sem linhas, diz que o aviso é restrito em vez de "nenhum alerta"', () => {
    montar();

    expect(screen.getByText(/restrito a supervisores/i)).toBeTruthy();
    expect(screen.queryByText('Nenhum alerta nos níveis selecionados.')).toBeNull();
  });

  it('para o supervisor, lista vazia continua sendo "nenhum alerta"', () => {
    state.supervisor = true;
    montar();

    expect(screen.getByText('Nenhum alerta nos níveis selecionados.')).toBeTruthy();
  });

  it('com o banco liberado, mostra produto, variação e data prevista', async () => {
    state.alerts = [
      { variant_id: 'v1', supplier_id: null, supplier_sku: null, nivel_alerta: 'RUPTURA' },
    ];
    montar();

    expect(await screen.findByText('Squeeze Azul')).toBeTruthy();
    expect(screen.getByText('Previsão 15/01 (300)')).toBeTruthy();
  });
});
