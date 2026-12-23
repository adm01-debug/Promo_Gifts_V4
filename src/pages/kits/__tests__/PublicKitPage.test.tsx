/**
 * PublicKitPage (/kit/:token) — link inválido, kit renderizado e, sobretudo,
 * a garantia de que nada sensível aparece: `get_kit_public_by_token` monta o
 * payload chave a chave e `stock` não está entre elas (decisão do dono,
 * 16/12/2026 — estoque e custo não vão a usuário anônimo).
 */
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicKitPage from '../PublicKitPage';

const untypedRpc = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => untypedRpc(...args),
}));

const PAYLOAD = {
  token: {
    status: 'active',
    expires_at: '2027-01-17T00:00:00Z',
    client_name: 'Cooperativa Alfa',
    viewed_at: null,
  },
  kit: {
    id: 'kit-1',
    name: 'Kit Boas-Vindas',
    description: 'Para novos colaboradores',
    kit_type: 'corporativo',
    kit_quantity: 120,
    total_price: 9600,
    items_price: 7200,
    box_price: 1200,
    personalization_price: 1200,
    color: '#3B82F6',
    icon: 'Package',
    box: {
      id: 'box-1',
      name: 'Caixa rígida 20x15',
      sku: 'CX-2015',
      imageUrl: null,
      boxType: 'rigida',
      material: 'papelão',
      price: 10,
      internalWidth: 20,
      internalHeight: 15,
      internalDepth: 8,
    },
    items: [
      {
        id: 'it-1',
        name: 'Garrafa térmica 500ml',
        sku: 'GT-500',
        imageUrl: null,
        category: 'Bebidas',
        material: 'inox',
        quantity: 1,
        price: 42.5,
        width: 7,
        height: 25,
        depth: 7,
        weight: 0.4,
        allowsPersonalization: true,
        isOptional: false,
      },
    ],
  },
};

/** Thenable igual ao builder do PostgREST: tem `.then`, não tem `.catch`. */
function thenable(value: unknown) {
  return { then: (res: (v: unknown) => unknown) => Promise.resolve(value).then(res) };
}

function renderPage(token = 'tok-abcdefgh') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/kit/${token}`]}>
        <Routes>
          <Route path="/kit/:token" element={<PublicKitPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PublicKitPage', () => {
  beforeEach(() => {
    untypedRpc.mockReset();
  });

  it('mostra o kit, os itens e o total quando o token vale', async () => {
    untypedRpc.mockImplementation((fn: string) =>
      fn === 'get_kit_public_by_token'
        ? Promise.resolve({ data: PAYLOAD, error: null })
        : thenable({ data: true, error: null }),
    );

    renderPage();

    expect(await screen.findByText('Kit Boas-Vindas')).toBeInTheDocument();
    expect(screen.getByText('Para novos colaboradores')).toBeInTheDocument();
    expect(screen.getByText('Para Cooperativa Alfa')).toBeInTheDocument();
    expect(screen.getByText('Garrafa térmica 500ml')).toBeInTheDocument();
    expect(screen.getByText('Caixa rígida 20x15')).toBeInTheDocument();
    expect(screen.getByText('Total do kit')).toBeInTheDocument();
  });

  it('registra a abertura do link uma única vez', async () => {
    untypedRpc.mockImplementation((fn: string) =>
      fn === 'get_kit_public_by_token'
        ? Promise.resolve({ data: PAYLOAD, error: null })
        : thenable({ data: true, error: null }),
    );

    renderPage();
    await screen.findByText('Kit Boas-Vindas');

    await waitFor(() => {
      const marcacoes = untypedRpc.mock.calls.filter(([fn]) => fn === 'mark_kit_viewed');
      expect(marcacoes).toHaveLength(1);
      expect(marcacoes[0]?.[1]).toEqual({ _token: 'tok-abcdefgh' });
    });
  });

  it('cai em link inválido quando a RPC devolve null (inexistente, revogado ou vencido)', async () => {
    untypedRpc.mockResolvedValue({ data: null, error: null });

    renderPage();

    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument();
    // Sem payload não há telemetria: não existe token para marcar.
    expect(untypedRpc.mock.calls.some(([fn]) => fn === 'mark_kit_viewed')).toBe(false);
  });

  it('mostra falha de conexão quando a RPC erra', async () => {
    untypedRpc.mockResolvedValue({ data: null, error: { message: 'network down' } });

    renderPage();

    expect(await screen.findByText('Não foi possível abrir o kit')).toBeInTheDocument();
  });

  it('não imprime estoque mesmo se o payload trouxer a chave', async () => {
    // Blindagem contra regressão: se um dia alguém ampliar o jsonb da RPC, a
    // tela ainda não pode exibir estoque a usuário anônimo.
    const comEstoque = {
      ...PAYLOAD,
      kit: {
        ...PAYLOAD.kit,
        items: [{ ...PAYLOAD.kit.items[0], stock: 777 }],
      },
    };
    untypedRpc.mockImplementation((fn: string) =>
      fn === 'get_kit_public_by_token'
        ? Promise.resolve({ data: comEstoque, error: null })
        : thenable({ data: true, error: null }),
    );

    const { container } = renderPage();
    await screen.findByText('Garrafa térmica 500ml');

    expect(container.textContent).not.toContain('777');
  });
});
