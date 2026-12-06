import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  cobertura: {
    isLoading: false,
    isError: false,
    error: null as Error | null,
    data: null as unknown,
  },
  lacunas: {
    isLoading: false,
    isError: false,
    error: null as Error | null,
    data: [] as unknown[],
  },
  buscas: [] as string[],
}));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

// O painel de saude tem teste proprio (PackagingHealthPanel.test.tsx); aqui so
// precisa nao quebrar a arvore.
vi.mock('@/components/admin/packaging/PackagingHealthPanel', () => ({
  PackagingHealthPanel: () => null,
}));

vi.mock('@/hooks/products/usePackagingCoverage', () => ({
  usePackagingCoverage: () => ({ ...mocks.cobertura, refetch: vi.fn() }),
  usePackagingGaps: (busca: string) => {
    mocks.buscas.push(busca);
    return { ...mocks.lacunas, refetch: vi.fn() };
  },
}));

const { default: AdminEmbalagensPage } = await import('@/pages/admin/AdminEmbalagensPage');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null, children));
  return render(createElement(AdminEmbalagensPage), { wrapper });
}

const COBERTURA = {
  produtos_ativos: 7076,
  com_opcao: 2004,
  sem_opcao: 4210,
  sem_medida: 1950,
  embalagens: [
    {
      id: 'emb-1',
      sku: 'CX50PP',
      name: 'Caixa dobrável',
      fornecedor: 'Asia',
      packaging_material: 'papelão',
      internal_height_cm: 10,
      internal_width_cm: 25,
      internal_length_cm: 31,
      weight_g: 180,
      cost_price: 4.5,
      qtd_produtos_compativeis: 1204,
    },
    {
      id: 'emb-2',
      sku: 'CX01PP',
      name: 'Caixa kit escritório',
      fornecedor: null,
      packaging_material: null,
      internal_height_cm: null,
      internal_width_cm: null,
      internal_length_cm: null,
      weight_g: null,
      cost_price: null,
      qtd_produtos_compativeis: 0,
    },
  ],
};

const LACUNAS = [
  {
    id: 'p-1',
    sku: 'BN10P',
    name: 'Boné com 6 gomos',
    fornecedor: 'Asia',
    dimensoes: null,
    height_cm: null,
    width_cm: null,
    length_cm: null,
    weight_g: 90,
  },
];

beforeEach(() => {
  mocks.cobertura = { isLoading: false, isError: false, error: null, data: COBERTURA };
  mocks.lacunas = { isLoading: false, isError: false, error: null, data: LACUNAS };
  mocks.buscas = [];
});

describe('AdminEmbalagensPage', () => {
  it('mostra a cobertura apurada e o catálogo de embalagens', () => {
    renderPage();
    expect(screen.getByTestId('page-title-embalagens')).toBeInTheDocument();
    expect(screen.getByTestId('embalagens-kpis')).toBeInTheDocument();
    expect(screen.getByText('2.004')).toBeInTheDocument();
    expect(screen.getByText('28% dos 7.076 ativos')).toBeInTheDocument();
    expect(screen.getByText('4.210')).toBeInTheDocument();
    expect(screen.getByText('1.950')).toBeInTheDocument();
    expect(screen.getAllByTestId('linha-embalagem')).toHaveLength(2);
    expect(screen.getByText('10 × 25 × 31 cm')).toBeInTheDocument();
    expect(screen.getByText('R$ 4,50')).toBeInTheDocument();
    expect(screen.getByText('1.204')).toBeInTheDocument();
    expect(screen.getByText('nenhum')).toBeInTheDocument();
  });

  it('lista produtos sem caixa com link para o cadastro', () => {
    renderPage();
    expect(screen.getAllByTestId('linha-sem-caixa')).toHaveLength(1);
    expect(screen.getByText('BN10P')).toBeInTheDocument();
    expect(screen.getByText('sem medidas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir produto' })).toHaveAttribute(
      'href',
      '/admin/cadastros/produto/p-1',
    );
  });

  it('repassa a busca para o hook', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByTestId('busca-embalagens'), 'bone');
    expect(mocks.buscas.at(-1)).toBe('bone');
  });

  it('mostra vazio quando a busca não acha produto sem caixa', () => {
    mocks.lacunas = { isLoading: false, isError: false, error: null, data: [] };
    renderPage();
    expect(screen.getByText('Nenhum produto ativo sem caixa nesta busca.')).toBeInTheDocument();
  });

  it('mostra erro e esqueleto de carregamento', () => {
    mocks.cobertura = {
      isLoading: false,
      isError: true,
      error: new Error('permission denied for view vw_packagings_catalog'),
      data: null,
    };
    const { unmount } = renderPage();
    expect(screen.getByTestId('embalagens-error')).toBeInTheDocument();
    expect(
      screen.getByText('permission denied for view vw_packagings_catalog'),
    ).toBeInTheDocument();
    unmount();

    mocks.cobertura = { isLoading: true, isError: false, error: null, data: null };
    renderPage();
    expect(screen.getByTestId('embalagens-loading')).toBeInTheDocument();
  });
});
