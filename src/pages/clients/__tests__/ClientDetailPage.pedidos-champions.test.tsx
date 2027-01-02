import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/hooks/crm', () => ({
  useCrmCompany: () => ({
    data: { id: 'cli-1', title: 'Metalúrgica Alfa' },
    isLoading: false,
  }),
  useClientTopProducts: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/components/clients/ClientDetailHeader', () => ({
  ClientDetailHeader: () => <div />,
}));
vi.mock('@/components/assistant', () => ({
  SalesAssistantCard: () => <div />,
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import ClientDetailPage from '../ClientDetailPage';

describe('ClientDetailPage — histórico de pedidos sem fonte (E066)', () => {
  it('sem pedidos locais, aponta o Promo Champions em vez de "Sem dados"', () => {
    render(
      <MemoryRouter>
        <ClientDetailPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('client-top-products-sem-fonte')).toHaveTextContent(
      /Pedidos ficam no Promo Champions/,
    );
    expect(screen.queryByText('Sem dados de produtos ainda.')).toBeNull();
  });
});
