import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createElement, type ReactNode } from 'react';

const rpcMock = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));

vi.mock('@/components/seo/PageSEO', () => ({
  PageSEO: () => null,
}));

const LINHAS = [
  {
    product_id: 'p-1',
    product_name: 'Caneca Térmica 450ml',
    sku: 'XBZ-1001',
    supplier_reference: '1001',
    supplier_name: 'XBZ',
    reasons: ['sem_imagem'],
    created_at: '2026-12-17T10:00:00Z',
    released_at: null,
  },
  {
    product_id: 'p-2',
    product_name: 'Mochila Executiva',
    sku: null,
    supplier_reference: 'ASIA-77',
    supplier_name: 'Asia',
    reasons: ['sem_imagem', 'sem_preco'],
    created_at: '2026-12-16T08:30:00Z',
    released_at: null,
  },
  {
    product_id: 'p-3',
    product_name: 'Squeeze Inox',
    sku: 'SM-9',
    supplier_reference: null,
    supplier_name: 'Só Marcas',
    reasons: [],
    created_at: '2026-12-10T12:00:00Z',
    released_at: '2026-12-12T09:15:00Z',
  },
];

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return createElement(
    QueryClientProvider,
    { client },
    createElement(MemoryRouter, null, children),
  );
}

async function renderPage() {
  const { default: AdminPortaoPublicacaoPage } =
    await import('@/pages/admin/AdminPortaoPublicacaoPage');
  return render(createElement(AdminPortaoPublicacaoPage), { wrapper });
}

describe('AdminPortaoPublicacaoPage', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it('chama a RPC do portão só com as esperas abertas e o limite da fila', async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });
    await renderPage();

    await waitFor(() => expect(rpcMock).toHaveBeenCalled());
    expect(rpcMock).toHaveBeenCalledWith('fn_admin_list_publication_holds', {
      p_only_open: true,
      p_limit: 200,
    });
  });

  it('lista o produto que está esperando e o motivo em português', async () => {
    rpcMock.mockResolvedValue({ data: LINHAS, error: null });
    await renderPage();

    await waitFor(() => expect(screen.getByTestId('portao-table')).toBeInTheDocument());

    expect(screen.getByText('Caneca Térmica 450ml')).toBeInTheDocument();
    expect(screen.getByText('Mochila Executiva')).toBeInTheDocument();
    // dois produtos sem foto, um deles também sem preço
    expect(screen.getAllByText('Sem foto')).toHaveLength(2);
    expect(screen.getByText('Sem preço')).toBeInTheDocument();
    // a linha já liberada aparece como publicada, não como espera
    expect(screen.getByText('Publicado')).toBeInTheDocument();
    // o contador conta só quem ainda espera
    expect(screen.getByTestId('portao-total')).toHaveTextContent('2 produtos esperando');
  });

  it('leva ao cadastro do produto pelo id da espera', async () => {
    rpcMock.mockResolvedValue({ data: [LINHAS[0]], error: null });
    await renderPage();

    await waitFor(() => expect(screen.getByTestId('portao-table')).toBeInTheDocument());
    expect(screen.getAllByTestId('portao-product-link')[0]).toHaveAttribute(
      'href',
      '/admin/cadastros/produto/p-1',
    );
  });

  it('mostra o estado vazio quando ninguém está esperando', async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });
    await renderPage();

    await waitFor(() => expect(screen.getByTestId('portao-empty')).toBeInTheDocument());
    expect(screen.getByTestId('portao-empty')).toHaveTextContent(
      'Nenhum produto esperando foto ou preço',
    );
  });

  it('mostra o erro quando a RPC recusa o acesso', async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: new Error('Acesso restrito a administradores.'),
    });
    await renderPage();

    await waitFor(() => expect(screen.getByTestId('portao-error')).toBeInTheDocument());
    expect(screen.getByTestId('portao-error')).toHaveTextContent(
      'Acesso restrito a administradores.',
    );
  });
});
