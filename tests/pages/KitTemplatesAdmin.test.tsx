/** Lista de templates de kit do admin e a página de métricas de adoção. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import KitTemplatesAdminPage from '@/pages/admin/KitTemplatesAdminPage';
import KitTemplatesMetricsPage from '@/pages/admin/KitTemplatesMetricsPage';

const modelo = (id: string, name: string, category: string, usage_count: number) => ({
  id,
  name,
  category,
  usage_count,
  description: null,
  color: '#3B82F6',
  icon: 'Package',
  tag: null,
  total_price: 79.9,
  is_active: true,
  updated_at: '2026-12-01T12:00:00Z',
});
const MODELOS = [modelo('1', 'Boas-vindas', 'Onboarding', 7), modelo('2', 'Evento', 'Feira', 1)];

vi.mock('@/hooks/admin', () => ({
  useAdminKitTemplates: () => ({
    templates: MODELOS,
    isLoading: false,
    upsert: vi.fn(),
    isUpserting: false,
    remove: vi.fn(),
    toggleActive: vi.fn(),
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const linhas =
        tabela === 'kit_templates'
          ? MODELOS
          : [
              { id: 'k1', items_data: [{ sku: 'CAN', name: 'Caneta' }, { sku: 'CAD' }] },
              { id: 'k2', items_data: [{ sku: 'can', name: 'Caneta' }] },
              { id: 'k3', items_data: 'corrompido' },
            ];
      const consulta = {
        select: () => consulta,
        order: () => consulta,
        limit: () => consulta,
        then: (resolver: (r: unknown) => unknown) => resolver({ data: linhas, error: null }),
      };
      return consulta;
    },
  },
}));

const montar = (pagina: ReactNode) =>
  render(
    <HelmetProvider>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>{pagina}</MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );

describe('admin — templates de kit', () => {
  it('lista e filtra por nome ou categoria', () => {
    montar(<KitTemplatesAdminPage />);
    expect(screen.getByRole('heading', { name: 'Boas-vindas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Evento' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar template'), { target: { value: 'feira' } });
    expect(screen.queryByRole('heading', { name: 'Boas-vindas' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Evento' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar template'), { target: { value: 'xyz' } });
    expect(screen.getByText('Nenhum template cadastrado.')).toBeInTheDocument();
  });

  it('métricas somam clonagens, contam populares e ranqueiam itens sem diferenciar caixa', async () => {
    montar(<KitTemplatesMetricsPage />);
    expect(await screen.findByText('Boas-vindas')).toBeInTheDocument();
    const cartao = (rotulo: string) => screen.getByText(rotulo).parentElement!;
    expect(cartao('Templates ativos')).toHaveTextContent('2');
    expect(cartao('Clonagens totais')).toHaveTextContent('8');
    expect(cartao('Templates populares (≥5 usos)')).toHaveTextContent('1');
    const primeiro = (await screen.findByText('1.')).parentElement!;
    expect(within(primeiro).getByText('Caneta')).toBeInTheDocument();
    expect(within(primeiro).getByText('2×')).toBeInTheDocument();
  });
});
