import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  respostas: [] as Array<{ data: unknown; error: { message: string } | null; count?: number }>,
  chamadas: [] as string[],
  auth: { rolesLoaded: true, isAdmin: true },
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: (tabela: string) => {
    h.chamadas.push(tabela);
    const proxima = () => h.respostas.shift() ?? { data: [], error: null, count: 0 };
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'or', 'order', 'ilike']) q[m] = () => q;
    q.limit = () => Promise.resolve(proxima());
    q.range = () => Promise.resolve(proxima());
    return q;
  },
}));

import AdminDadosBackendPage from '../AdminDadosBackendPage';

function montar(rota = '/admin/dados-backend') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[rota]}>
        <AdminDadosBackendPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminDadosBackendPage', () => {
  beforeEach(() => {
    h.respostas = [];
    h.chamadas = [];
    h.auth = { rolesLoaded: true, isAdmin: true };
  });

  it('lista os grupos e filtra as tabelas pelo texto', () => {
    montar();
    expect(screen.getByText('Papelaria e cadernos')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filtrar tabelas'), { target: { value: 'gramatura' } });
    expect(screen.getByTestId('backend-item-paper_weights')).toBeInTheDocument();
    expect(screen.queryByTestId('backend-item-binding_types')).not.toBeInTheDocument();
  });

  it('sem tabela escolhida não consulta o banco', () => {
    montar();
    expect(h.chamadas).toHaveLength(0);
    expect(screen.getByText(/Escolha uma tabela/)).toBeInTheDocument();
  });

  it('mostra linhas, total e esconde colunas sensíveis', async () => {
    h.respostas = [
      {
        data: [{ id: '3f1c9a7e-5b2d-4c8e-9a10-2b7d6e5f4a3c', nome: '75 g', api_token: 'segredo' }],
        error: null,
      },
      {
        data: [{ id: '3f1c9a7e-5b2d-4c8e-9a10-2b7d6e5f4a3c', nome: '75 g' }],
        error: null,
        count: 1,
      },
    ];
    montar('/admin/dados-backend?tabela=paper_weights');
    await waitFor(() => expect(screen.getAllByTestId('backend-row')).toHaveLength(1));
    expect(screen.getByText('75 g')).toBeInTheDocument();
    expect(screen.queryByText('api_token')).not.toBeInTheDocument();
    expect(screen.queryByText('segredo')).not.toBeInTheDocument();
    expect(screen.getByTestId('backend-total').textContent).toContain('1 registro');
  });

  it('abre o detalhe do registro ao clicar na linha', async () => {
    h.respostas = [
      { data: [{ nome: '90 g' }], error: null },
      { data: [{ nome: '90 g' }], error: null, count: 1 },
    ];
    montar('/admin/dados-backend?tabela=paper_weights');
    const linha = await screen.findByTestId('backend-row');
    fireEvent.click(linha);
    expect(await screen.findByTestId('backend-row-sheet')).toBeInTheDocument();
  });

  it('tabela sem linhas visíveis mostra o estado vazio', async () => {
    h.respostas = [{ data: [], error: null }];
    montar('/admin/dados-backend?tabela=paper_weights');
    expect(await screen.findByTestId('backend-empty')).toBeInTheDocument();
  });

  it('erro do banco aparece na tela, sem quebrar', async () => {
    h.respostas = [{ data: null, error: { message: 'permission denied for table x' } }];
    montar('/admin/dados-backend?tabela=paper_weights');
    expect(await screen.findByTestId('backend-error')).toHaveTextContent('permission denied');
  });

  it('quem não é admin não dispara nenhuma consulta', () => {
    h.auth = { rolesLoaded: true, isAdmin: false };
    montar('/admin/dados-backend?tabela=paper_weights');
    expect(h.chamadas).toHaveLength(0);
  });
});
