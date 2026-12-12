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

vi.mock('@/hooks/products/useFiscalHealth', () => ({
  useFiscalHealth: () => ({ ...mocks.state }),
}));

const { default: AdminSaudeFiscalPage } = await import('@/pages/admin/AdminSaudeFiscalPage');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null, children));
  return render(createElement(AdminSaudeFiscalPage), { wrapper });
}

const DADOS = {
  semCodigo: [
    {
      productId: 'p1',
      nome: 'Caneca térmica',
      skuPromo: 'CAN-1',
      fornecedor: 'XBZ Brindes',
      estoque: 900,
      ativo: true,
      temLinhaFiscal: true,
    },
    {
      productId: 'p2',
      nome: 'Boné trucker',
      skuPromo: 'BON-1',
      fornecedor: 'Só Marcas',
      estoque: 120,
      ativo: false,
      temLinhaFiscal: false,
    },
  ],
  semCodigoTotal: 76,
  semCodigoAtivos: 48,
  estoqueParado: 7896,
  semLinhaFiscal: 21,
  foraDaReferencia: [
    {
      productId: 'p9',
      nome: 'Mochila',
      skuPromo: 'MOC-9',
      codigoDigitado: '9999.99.99',
      temVinculo: false,
    },
  ],
  foraDaReferenciaTotal: 31,
  codigosDistintosFora: 17,
  semAliquota: 2794,
  linhasFiscais: 8460,
  produtosTotal: 8481,
  referenciaTotal: 261,
  referenciaSemAliquota: 215,
  referenciaAtualizadaEm: '2026-03-25T18:58:55Z',
  camposVazios: ['EAN', 'CEST', 'CST de ICMS'],
  truncado: false,
};

beforeEach(() => {
  mocks.state.isLoading = false;
  mocks.state.isError = false;
  mocks.state.error = null;
  mocks.state.data = DADOS;
});

describe('AdminSaudeFiscalPage', () => {
  it('mostra esqueleto enquanto carrega', () => {
    mocks.state.isLoading = true;
    mocks.state.data = null;
    renderPage();
    expect(screen.getByTestId('saude-fiscal-loading')).toBeInTheDocument();
  });

  it('mostra a mensagem de erro em vez de tela vazia', () => {
    mocks.state.isError = true;
    mocks.state.error = new Error('permissão negada');
    mocks.state.data = null;
    renderPage();
    expect(screen.getByTestId('saude-fiscal-erro')).toHaveTextContent('permissão negada');
  });

  it('publica os quatro números que travam faturamento', () => {
    renderPage();
    expect(screen.getByTestId('page-title-saude-fiscal')).toBeInTheDocument();
    expect(screen.getByText('76')).toBeInTheDocument();
    expect(screen.getByText('48 estão à venda')).toBeInTheDocument();
    expect(screen.getByText('7.896')).toBeInTheDocument();
    expect(screen.getByText('31')).toBeInTheDocument();
    expect(screen.getByText('17 códigos diferentes')).toBeInTheDocument();
    expect(screen.getByText('2.794')).toBeInTheDocument();
  });

  it('avisa a data da referência e os campos sem nenhum valor', () => {
    renderPage();
    const base = screen.getByTestId('saude-fiscal-base');
    expect(base).toHaveTextContent('25/03/2026');
    expect(base).toHaveTextContent('215');
    expect(base).toHaveTextContent('EAN, CEST, CST de ICMS');
  });

  it('liga cada produto da fila ao cadastro onde a correção é feita', () => {
    renderPage();
    expect(screen.getByText('Caneca térmica')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Abrir cadastro' });
    expect(links[0]).toHaveAttribute('href', '/admin/cadastros/produto/p1');
    expect(screen.getByText('9999.99.99')).toBeInTheDocument();
  });

  it('filtra a fila por produto, código ou fornecedor', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Buscar produto sem código fiscal'), 'Só Marcas');
    expect(screen.queryByText('Caneca térmica')).not.toBeInTheDocument();
    expect(screen.getByText('Boné trucker')).toBeInTheDocument();
  });

  it('diz que não há fila quando o cadastro está completo', () => {
    mocks.state.data = {
      ...DADOS,
      semCodigo: [],
      semCodigoTotal: 0,
      semCodigoAtivos: 0,
      estoqueParado: 0,
      foraDaReferencia: [],
    };
    renderPage();
    expect(screen.getByTestId('saude-fiscal-sem-fila')).toHaveTextContent(
      'Nada travando faturamento.',
    );
    expect(
      screen.getByText('Todos os códigos fiscais lançados existem na tabela de referência.'),
    ).toBeInTheDocument();
  });
});
