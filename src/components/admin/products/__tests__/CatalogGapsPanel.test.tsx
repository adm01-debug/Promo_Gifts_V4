import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogGapsPanel } from '../CatalogGapsPanel';

interface Pedido {
  tabela: string;
  colunas: string;
  filtros: Array<[string, unknown]>;
  faixa?: [number, number];
}

const pedidos = vi.hoisted((): Pedido[] => []);
const responder = vi.hoisted(() => vi.fn<(pedido: Pedido) => unknown>());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: (colunas: string) => {
        const pedido: Pedido = { tabela, colunas, filtros: [] };
        pedidos.push(pedido);
        const filtrar = (coluna: string, valor: unknown) => {
          pedido.filtros.push([coluna, valor]);
          return consulta;
        };
        const consulta = {
          eq: filtrar,
          is: filtrar,
          order: () => consulta,
          range: (de: number, ate: number) => {
            pedido.faixa = [de, ate];
            return consulta;
          },
          overrideTypes: () => consulta,
          then: (resolver: (valor: unknown) => unknown) =>
            Promise.resolve(responder(pedido)).then(resolver),
        };
        return consulta;
      },
    }),
  },
}));

const montar = () =>
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <CatalogGapsPanel />
      </QueryClientProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  pedidos.length = 0;
  responder.mockImplementation((pedido) => {
    if (pedido.tabela === 'v_suppliers_public') {
      return { data: [{ id: 'f1', name: 'Fornecedor Um' }], error: null };
    }
    if (pedido.faixa) {
      return { data: [{ id: 'p1', name: 'Garrafa', sku: 'G-1' }], count: 40, error: null };
    }
    const semCapacidade = pedido.filtros.some(([coluna]) => coluna === 'capacity_ml');
    return { count: semCapacidade ? 7 : 40, error: null };
  });
});

describe('CatalogGapsPanel', () => {
  it('conta por fornecedor e leva cada produto ao cadastro', async () => {
    montar();

    expect(await screen.findByText('Fornecedor Um')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '7' })).toHaveLength(2);
    expect(await screen.findByRole('link', { name: 'Editar Garrafa' })).toHaveAttribute(
      'href',
      '/admin/cadastros/produto/p1',
    );
  });

  it('pagina a lista no servidor e troca de campo pelo número', async () => {
    montar();
    await screen.findByText('Fornecedor Um');

    fireEvent.click(await screen.findByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(pedidos.some((p) => p.faixa?.[0] === 25)).toBe(true));

    fireEvent.click(screen.getAllByRole('button', { name: '7' })[0]);
    await waitFor(() =>
      expect(
        pedidos.some(
          (p) =>
            p.faixa?.[0] === 0 &&
            p.filtros.some(([c]) => c === 'capacity_ml') &&
            p.filtros.some(([c, v]) => c === 'supplier_id' && v === 'f1'),
        ),
      ).toBe(true),
    );
  });

  it('erro na contagem aparece com opção de tentar de novo', async () => {
    responder.mockReturnValue({ data: null, count: null, error: { message: 'falhou' } });
    montar();

    expect(await screen.findByText('Não foi possível contar as lacunas.')).toBeInTheDocument();
  });
});
