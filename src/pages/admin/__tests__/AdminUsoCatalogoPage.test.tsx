/**
 * Garante que /admin/uso-do-catalogo mostra os números do banco, o aviso de
 * representatividade e os estados de carregando / erro / vazio.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  estado: {
    isLoading: false,
    isError: false,
    error: null as Error | null,
    data: null as unknown,
  },
  periodos: [] as Array<number | null>,
}));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/admin/useCatalogUsageAnalytics', () => ({
  useCatalogUsageAnalytics: (dias: number | null) => {
    mocks.periodos.push(dias);
    return { ...mocks.estado };
  },
}));

const { default: AdminUsoCatalogoPage } = await import('@/pages/admin/AdminUsoCatalogoPage');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(createElement(AdminUsoCatalogoPage), { wrapper });
}

const DADOS = {
  ordenacao: {
    total: 2826,
    usuarios: 1,
    porOrdenacao: [
      { sortBy: 'price-asc', n: 1084, pct: 38.4 },
      { sortBy: 'price-desc', n: 835, pct: 29.5 },
      { sortBy: 'best-seller-supplier', n: 3, pct: 0.1 },
    ],
    transicoes: [{ de: 'name', para: 'price-asc', n: 613 }],
    semResultado: 918,
    semResultadoPct: 32.5,
    comBusca: 31,
    mediaResultadosComBusca: 104,
    mediaResultadosSemBusca: 2814,
    primeiro: '2026-05-30T00:00:00Z',
    ultimo: '2026-10-18T00:00:00Z',
    truncado: false,
  },
  voz: {
    total: 63,
    usuarios: 1,
    sucesso: 0,
    falha: 63,
    duracaoMediaMs: 6423,
    porAcao: [{ action: 'answer', n: 63 }],
    ultimos: [
      {
        id: 'v-1',
        transcript: 'buscar squeeze azul',
        action: 'answer',
        success: false,
        created_at: '2026-10-23T13:00:00Z',
      },
    ],
    primeiro: '2026-06-03T00:00:00Z',
    ultimo: '2026-10-23T00:00:00Z',
    truncado: false,
  },
};

beforeEach(() => {
  mocks.estado.isLoading = false;
  mocks.estado.isError = false;
  mocks.estado.error = null;
  mocks.estado.data = null;
  mocks.periodos.length = 0;
});

describe('AdminUsoCatalogoPage', () => {
  it('mostra skeleton enquanto carrega', () => {
    mocks.estado.isLoading = true;
    renderPage();
    expect(screen.getByTestId('uso-catalogo-loading')).toBeInTheDocument();
  });

  it('mostra o erro em vez de tela em branco', () => {
    mocks.estado.isError = true;
    mocks.estado.error = new Error('permission denied');
    renderPage();
    expect(screen.getByTestId('uso-catalogo-erro')).toHaveTextContent('permission denied');
  });

  it('mostra os números do período e o critério mais usado', () => {
    mocks.estado.data = DADOS;
    renderPage();
    expect(screen.getByTestId('page-title-uso-catalogo')).toBeInTheDocument();
    expect(screen.getByText('2.826')).toBeInTheDocument();
    // Aparece no cartão "Critério preferido" e na tabela de critérios.
    expect(screen.getAllByText('Preço (Menor → Maior)').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.getByText('918 vezes sem nenhum produto na tela')).toBeInTheDocument();
  });

  it('avisa de quantas pessoas a base saiu, para não comparar vendedores', () => {
    mocks.estado.data = DADOS;
    renderPage();
    expect(screen.getByTestId('uso-catalogo-representatividade')).toHaveTextContent(
      'não quem na equipe usa',
    );
    expect(screen.getByTestId('uso-catalogo-representatividade')).toHaveTextContent('1 pessoa');
  });

  it('mostra o comando de voz com o resultado real de cada tentativa', () => {
    mocks.estado.data = DADOS;
    renderPage();
    expect(screen.getByText('buscar squeeze azul')).toBeInTheDocument();
    expect(screen.getByText('Falhou')).toBeInTheDocument();
  });

  it('não mostra tabela vazia sem evento no período', () => {
    mocks.estado.data = {
      ordenacao: { ...DADOS.ordenacao, total: 0, porOrdenacao: [], transicoes: [] },
      voz: { ...DADOS.voz, total: 0, ultimos: [], porAcao: [] },
    };
    renderPage();
    expect(screen.getByText('Nenhuma reordenação registrada no período.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum comando de voz registrado no período.')).toBeInTheDocument();
  });

  it('troca o período consultado ao clicar no filtro', async () => {
    mocks.estado.data = DADOS;
    renderPage();
    expect(mocks.periodos[0]).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '30 dias' }));
    expect(mocks.periodos).toContain(30);
  });
});
