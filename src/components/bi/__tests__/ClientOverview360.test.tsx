import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ClientBI } from '@/hooks/bi/useClientBI';

const biMock = vi.fn<() => ClientBI>();
vi.mock('@/hooks/bi/useClientBI', () => ({
  useClientBI: () => biMock(),
}));

import { ClientOverview360 } from '@/components/bi/ClientOverview360';

const empty = { ltv: 0, avgTicket: 0, ordersCount: 0 };
const baseBI: ClientBI = {
  isMock: true,
  ...empty,
  lastOrderDate: null,
  daysSinceLastOrder: null,
  topCategories: [],
  recentOrders: [],
  current90d: empty,
  previous90d: empty,
  delta: { ltvDeltaPct: 0, avgTicketDeltaPct: 0, ordersCountDeltaPct: 0, hasPreviousData: false },
  isLoading: false,
  isError: false,
  hasData: true,
};

describe('ClientOverview360', () => {
  beforeEach(() => biMock.mockReset());

  it('erro ao carregar pedidos não mostra zeros nem "Sem pedidos registrados"', () => {
    biMock.mockReturnValue({ ...baseBI, isError: true, hasData: false });
    render(<ClientOverview360 clientId="cli-1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Erro ao carregar pedidos');
    expect(screen.queryByText('Sem pedidos registrados')).toBeNull();
    expect(screen.queryByText('Nunca comprou')).toBeNull();
  });

  it('cliente sem pedidos aponta o Promo Champions como fonte (E066)', () => {
    biMock.mockReturnValue(baseBI);
    render(<ClientOverview360 clientId="cli-1" />);
    // Selo do topo e legenda do LTV apontam a mesma fonte.
    expect(screen.getAllByText(/Pedidos ficam no Promo Champions/)).toHaveLength(2);
    expect(screen.queryByText('Erro ao carregar pedidos')).toBeNull();
  });

  it('cliente sem pedidos não exibe R$ 0,00 como se fosse valor medido (E066)', () => {
    biMock.mockReturnValue(baseBI);
    render(<ClientOverview360 clientId="cli-1" />);
    expect(screen.queryByText(/R\$\s*0,00/)).toBeNull();
    expect(screen.getByText('Sem fonte de pedidos')).toBeInTheDocument();
  });
});
