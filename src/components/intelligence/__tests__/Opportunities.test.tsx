import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { OpportunityProduct } from '@/hooks/intelligence/useCommercialIntelligence.helpers';

const mockOpportunities = vi.fn();
vi.mock('@/hooks/intelligence', () => ({
  useOpportunities: (...args: unknown[]) => mockOpportunities(...args),
}));

import { Opportunities } from '../Opportunities';

const items: OpportunityProduct[] = [
  {
    productId: 'p1',
    productSku: 'SKU-1',
    productName: 'Caneca Térmica',
    productImage: null,
    quoteCount: 9,
    orderCount: 0,
    conversionRate: 0,
    opportunityScore: 100,
    reason: 'Cotado mas nunca vendido',
  },
  {
    productId: 'p2',
    productSku: null,
    productName: 'Mochila Executiva',
    productImage: null,
    quoteCount: 4,
    orderCount: 1,
    conversionRate: 25,
    opportunityScore: 50,
    reason: 'Conversão abaixo da média',
  },
];

beforeEach(() => {
  mockOpportunities.mockReset();
});

describe('Opportunities', () => {
  it('repassa a janela e os três filtros para o hook', () => {
    mockOpportunities.mockReturnValue({ data: items, isLoading: false });
    render(<Opportunities days={90} categoryId="cat-1" supplierId="sup-1" productId="prod-1" />);
    expect(mockOpportunities).toHaveBeenCalledWith(90, 'cat-1', 'sup-1', 'prod-1');
  });

  it('lista cada produto com conversão, volume e motivo', () => {
    mockOpportunities.mockReturnValue({ data: items, isLoading: false });
    render(<Opportunities />);
    expect(screen.getByText('🎯 Oportunidades perdidas')).toBeInTheDocument();
    expect(screen.getByText('Caneca Térmica')).toBeInTheDocument();
    expect(screen.getByText('(SKU-1)')).toBeInTheDocument();
    expect(screen.getByText('0% conv.')).toBeInTheDocument();
    expect(screen.getByText('9 cot. / 0 ped.')).toBeInTheDocument();
    expect(screen.getByText('Cotado mas nunca vendido')).toBeInTheDocument();
    expect(screen.getAllByTestId('opportunities-row')).toHaveLength(2);
  });

  it('sem SKU não renderiza parênteses vazios', () => {
    mockOpportunities.mockReturnValue({ data: [items[1]], isLoading: false });
    render(<Opportunities />);
    expect(screen.getByText('Mochila Executiva')).toBeInTheDocument();
    expect(screen.queryByText('()')).not.toBeInTheDocument();
  });

  it('carregando mostra esqueleto, não a lista', () => {
    mockOpportunities.mockReturnValue({ data: undefined, isLoading: true });
    render(<Opportunities />);
    expect(screen.getByTestId('opportunities-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('opportunities-row')).not.toBeInTheDocument();
  });

  it('lista vazia explica que não há conversão baixa no período', () => {
    mockOpportunities.mockReturnValue({ data: [], isLoading: false });
    render(<Opportunities />);
    expect(screen.getByTestId('opportunities-empty')).toBeInTheDocument();
    expect(
      screen.getByText('Nenhum produto cotado com conversão baixa no período.'),
    ).toBeInTheDocument();
  });
});
