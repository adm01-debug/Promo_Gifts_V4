import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  state: {
    isLoading: false,
    isError: false,
    error: null as Error | null,
    data: null as unknown,
  },
}));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/products/useSupplierPromises', () => ({
  useSupplierPromises: () => ({ ...mocks.state }),
}));

const { default: AdminPromessasFornecedorPage } =
  await import('@/pages/admin/AdminPromessasFornecedorPage');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null, children));
  return render(createElement(AdminPromessasFornecedorPage), { wrapper });
}

const DADOS = {
  promessas: [
    {
      id: 'e1',
      produtoId: 'p1',
      produto: 'Caderno A5 de capa dura',
      variante: 'CADERNO A5 | VERMELHO',
      fornecedor: 'Spot | Stricker',
      prometidaPara: '2026-12-10',
      primeiraPrometida: '2026-08-15',
      remarcacoes: 13,
      quantidadeAnunciada: 10000,
      estoqueFornecedor: 7300,
      estoqueProprio: 71156,
      ativo: true,
      semSaida: false,
      atrasada: false,
    },
    {
      id: 'e2',
      produtoId: 'p2',
      produto: 'Roller em metal',
      variante: 'ROLLER | AZUL',
      fornecedor: 'Spot | Stricker',
      prometidaPara: '2026-12-01',
      primeiraPrometida: '2026-09-25',
      remarcacoes: 2,
      quantidadeAnunciada: 4000,
      estoqueFornecedor: 0,
      estoqueProprio: 0,
      ativo: true,
      semSaida: true,
      atrasada: true,
    },
  ],
  abertasNaJanela: 49,
  atrasadas: 2,
  produtosEnvolvidos: 31,
  semSaida: 6,
  jaRemarcadas: 49,
  mediaRemarcacoes: 13.4,
  piorCasoRemarcacoes: 197,
  primeiraPromessaMaisAntiga: '2026-08-15',
  abertasAte30Dias: 1143,
  abertasDepoisDe30Dias: 1398,
  anunciosTotal: 25043,
  anunciosTrocados: 17166,
  chegadasRegistradas: 1824,
  chegadasCreditadasAntesDaData: 1544,
  ultimaSincronizacao: '2026-12-06T05:40:00Z',
  truncado: false,
};

beforeEach(() => {
  mocks.state.isLoading = false;
  mocks.state.isError = false;
  mocks.state.error = null;
  mocks.state.data = DADOS;
});

describe('AdminPromessasFornecedorPage', () => {
  it('mostra esqueleto enquanto carrega', () => {
    mocks.state.isLoading = true;
    mocks.state.data = null;
    renderPage();
    expect(screen.getByTestId('promessas-loading')).toBeInTheDocument();
  });

  it('mostra o erro em vez de tela vazia', () => {
    mocks.state.isError = true;
    mocks.state.error = new Error('permissão negada');
    mocks.state.data = null;
    renderPage();
    expect(screen.getByTestId('promessas-erro')).toHaveTextContent('permissão negada');
  });

  it('publica os números que decidem esperar ou comprar', () => {
    renderPage();
    expect(screen.getByTestId('page-title-promessas-fornecedor')).toBeInTheDocument();
    expect(screen.getByText('49')).toBeInTheDocument();
    expect(screen.getByText('31 produtos · 2 já venceram')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('49 de 49')).toBeInTheDocument();
    expect(screen.getByText('média de 13.4 remarcações · pior caso 197')).toBeInTheDocument();
    expect(screen.getByText('1.398')).toBeInTheDocument();
  });

  it('avisa quantas datas foram trocadas e quando foi a sincronização', () => {
    renderPage();
    const base = screen.getByTestId('promessas-base');
    expect(base).toHaveTextContent('25.043');
    expect(base).toHaveTextContent('17.166 foram trocadas por uma data nova antes de vencer');
    expect(base).toHaveTextContent('15/08/2026');
  });

  it('explica por que não mostra taxa de cumprimento', () => {
    renderPage();
    const aviso = screen.getByTestId('promessas-aviso-cumprimento');
    expect(aviso).toHaveTextContent('1.544 das 1.824');
    expect(aviso).toHaveTextContent('antes');
  });

  it('mostra a data atual ao lado da primeira prometida e marca sem saída', () => {
    renderPage();
    expect(screen.getByText('10/12/2026')).toBeInTheDocument();
    expect(screen.getAllByText('15/08/2026').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('13×')).toBeInTheDocument();
    expect(screen.getByText('Sem saída')).toBeInTheDocument();
    expect(screen.getByText('Venceu')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Cadastro' })[0]).toHaveAttribute(
      'href',
      '/admin/cadastros/produto/p1',
    );
  });

  it('filtra por produto, variação ou fornecedor', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Buscar promessa de reposição'), 'Roller');
    expect(screen.queryByText('Caderno A5 de capa dura')).not.toBeInTheDocument();
    expect(screen.getByText('Roller em metal')).toBeInTheDocument();
  });

  it('diz que não há promessa quando a janela está vazia', () => {
    mocks.state.data = { ...DADOS, promessas: [], abertasNaJanela: 0 };
    renderPage();
    expect(screen.getByTestId('promessas-vazio')).toHaveTextContent(
      'Nenhuma reposição prometida para esta janela.',
    );
  });
});
