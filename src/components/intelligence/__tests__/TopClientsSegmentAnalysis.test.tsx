import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { SegmentData } from '@/hooks/intelligence/useCommercialIntelligence.helpers';

const mockTopClients = vi.fn();
const mockSegments = vi.fn();
vi.mock('@/hooks/intelligence', () => ({
  useTopClients: (...args: unknown[]) => mockTopClients(...args),
  useSegmentAnalysis: (...args: unknown[]) => mockSegments(...args),
}));

import { TopClients } from '../TopClients';
import { SegmentAnalysis } from '../SegmentAnalysis';

const clients = [
  { clientName: 'Cliente A', company: 'Empresa A', orderCount: 4, revenue: 12000 },
  { clientName: 'Cliente B', company: null, orderCount: 2, revenue: 5000 },
];
const segments: SegmentData[] = [
  { segment: 'Indústria', orderCount: 6, revenue: 17000, averageTicket: 2833.33 },
];

beforeEach(() => {
  mockTopClients.mockReset();
  mockSegments.mockReset();
});

describe('TopClients', () => {
  it('repassa a janela e os filtros para o hook', () => {
    mockTopClients.mockReturnValue({ data: clients, isLoading: false });
    render(<TopClients days={90} categoryId="cat-1" supplierId="sup-1" />);
    expect(mockTopClients).toHaveBeenCalledWith(90, 'cat-1', 'sup-1');
  });

  it('lista clientes com faturamento e nº de pedidos', () => {
    mockTopClients.mockReturnValue({ data: clients, isLoading: false });
    render(<TopClients />);
    expect(screen.getByText('🏆 Top Clientes por Faturamento')).toBeInTheDocument();
    expect(screen.getByText('Cliente A')).toBeInTheDocument();
    expect(screen.getByText('(Empresa A)')).toBeInTheDocument();
    expect(screen.getByText('(4 ped.)')).toBeInTheDocument();
    expect(screen.getByText(/12\.000/)).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há venda no período', () => {
    mockTopClients.mockReturnValue({ data: [], isLoading: false });
    render(<TopClients />);
    expect(screen.getByText('Nenhuma venda no período.')).toBeInTheDocument();
  });

  it('mostra carregando', () => {
    mockTopClients.mockReturnValue({ data: undefined, isLoading: true });
    const { container } = render(<TopClients />);
    expect(container.querySelectorAll('.skeleton-shimmer').length).toBeGreaterThan(0);
  });
});

describe('SegmentAnalysis', () => {
  it('tem título próprio, distinto do card de clientes', () => {
    mockSegments.mockReturnValue({ data: segments, isLoading: false });
    render(<SegmentAnalysis />);
    expect(screen.getByText('🎯 Faturamento por Segmento')).toBeInTheDocument();
    expect(screen.queryByText('🏆 Top Clientes por Faturamento')).not.toBeInTheDocument();
  });

  it('lista segmentos com pedidos e faturamento', () => {
    mockSegments.mockReturnValue({ data: segments, isLoading: false });
    render(<SegmentAnalysis days={30} />);
    expect(mockSegments).toHaveBeenCalledWith(30, undefined, undefined);
    expect(screen.getByText('Indústria')).toBeInTheDocument();
    expect(screen.getByText(/6 pedidos/)).toBeInTheDocument();
  });

  it('mostra estado vazio sem segmentos', () => {
    mockSegments.mockReturnValue({ data: [], isLoading: false });
    render(<SegmentAnalysis />);
    expect(screen.getByText('Sem dados de segmentos ainda.')).toBeInTheDocument();
  });
});
