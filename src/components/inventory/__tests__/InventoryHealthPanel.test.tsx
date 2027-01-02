import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { InventoryHealth } from '@/hooks/stock/useInventoryHealth';

const mockHealth = vi.fn();
vi.mock('@/hooks/stock/useInventoryHealth', () => ({
  useInventoryHealth: () => mockHealth(),
}));

import { InventoryHealthPanel } from '../InventoryHealthPanel';

/** Payload real de get_inventory_health() em 2026-12-06, projeto doufsxqlfjyuvxuezpln. */
const real: InventoryHealth = {
  summary: {
    total_products: 8047,
    with_stock: 6290,
    with_stock_pct: 78.2,
    low_stock: 832,
    no_stock: 1757,
    no_stock_pct: 21.8,
  },
  inventory: {
    total_units: 108580444,
    total_value: 751529187.08,
    currency: 'BRL',
    note: 'Valor calculado via VSS cost_price (custo líquido fornecedor)',
  },
  alerts: { critical_low_stock: 832, out_of_stock: 1757 },
  generated_at: '2026-12-06T03:27:38.645457+00:00',
};

beforeEach(() => mockHealth.mockReset());

describe('InventoryHealthPanel', () => {
  it('mostra os quatro indicadores com os numeros do servidor', () => {
    mockHealth.mockReturnValue({ data: real, isLoading: false, isError: false });
    render(<InventoryHealthPanel />);

    expect(screen.getByText('Produtos ativos')).toBeInTheDocument();
    expect(screen.getByText('8.047')).toBeInTheDocument();
    expect(screen.getByText('6.290 com estoque (78.2%)')).toBeInTheDocument();

    expect(screen.getByText('Sem estoque')).toBeInTheDocument();
    expect(screen.getByText('1.757')).toBeInTheDocument();
    expect(screen.getByText('21.8% do catálogo ativo')).toBeInTheDocument();

    expect(screen.getByText('Estoque baixo')).toBeInTheDocument();
    expect(screen.getByText('832')).toBeInTheDocument();

    expect(screen.getByText('Valor imobilizado')).toBeInTheDocument();
    expect(screen.getByText('108.580.444 unidades')).toBeInTheDocument();
  });

  it('mostra a data de apuracao e a origem do valor', () => {
    mockHealth.mockReturnValue({ data: real, isLoading: false, isError: false });
    render(<InventoryHealthPanel />);
    expect(screen.getByText(/Apurado em/)).toBeInTheDocument();
    expect(screen.getByText(/custo líquido fornecedor/)).toBeInTheDocument();
  });

  it('mostra carregando', () => {
    mockHealth.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const { container } = render(<InventoryHealthPanel />);
    expect(container.querySelectorAll('.skeleton-shimmer').length).toBe(4);
  });

  it('mostra erro sem virar tela vazia', () => {
    mockHealth.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    render(<InventoryHealthPanel />);
    expect(screen.getByTestId('inventory-health-error')).toBeInTheDocument();
  });

  it('mostra estado vazio quando a RPC nao devolve payload valido', () => {
    mockHealth.mockReturnValue({ data: null, isLoading: false, isError: false });
    render(<InventoryHealthPanel />);
    expect(screen.getByTestId('inventory-health-empty')).toBeInTheDocument();
  });

  it('sem permissao de custo, mostra as unidades no lugar do valor imobilizado', () => {
    mockHealth.mockReturnValue({
      data: { ...real, inventory: { ...real.inventory, total_value: null, note: null } },
      isLoading: false,
      isError: false,
    });
    render(<InventoryHealthPanel />);

    expect(screen.getByText('Unidades em estoque')).toBeInTheDocument();
    expect(screen.getByText('108.580.444')).toBeInTheDocument();
    expect(screen.getByText('Produtos ativos')).toBeInTheDocument();
    expect(screen.queryByText('Valor imobilizado')).not.toBeInTheDocument();
    expect(screen.queryByText(/custo|R\$/)).not.toBeInTheDocument();
  });
});
