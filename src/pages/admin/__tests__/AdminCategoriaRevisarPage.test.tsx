import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createElement, type ReactNode } from 'react';
import { buildCategoryTree } from '@/hooks/products/useCategoryReviewQueue';
import type * as ReviewModule from '@/hooks/products/useCategoryReviewQueue';

const CATEGORIAS = [
  // Bar | Cozinha (mãe) → Abridores (final), Copos (mãe) → Taças (final)
  {
    id: 'c-bar',
    name: 'Bar | Cozinha',
    parent_id: null,
    full_path_readable: 'Bar | Cozinha',
    is_active: true,
  },
  {
    id: 'c-abr',
    name: 'Abridores',
    parent_id: 'c-bar',
    full_path_readable: 'Bar | Cozinha > Abridores',
    is_active: true,
  },
  {
    id: 'c-cop',
    name: 'Copos',
    parent_id: 'c-bar',
    full_path_readable: 'Bar | Cozinha > Copos',
    is_active: true,
  },
  {
    id: 'c-tac',
    name: 'Taças',
    parent_id: 'c-cop',
    full_path_readable: 'Bar | Cozinha > Copos > Taças',
    is_active: true,
  },
  // Papelaria (mãe) → Canetas (final); Lápis inativa não conta
  {
    id: 'c-pap',
    name: 'Papelaria',
    parent_id: null,
    full_path_readable: 'Papelaria',
    is_active: true,
  },
  {
    id: 'c-can',
    name: 'Canetas',
    parent_id: 'c-pap',
    full_path_readable: 'Papelaria > Canetas',
    is_active: true,
  },
  {
    id: 'c-lap',
    name: 'Lápis',
    parent_id: 'c-pap',
    full_path_readable: 'Papelaria > Lápis',
    is_active: false,
  },
];

const mocks = vi.hoisted(() => ({
  queue: {
    isLoading: false,
    isFetching: false,
    error: null as Error | null,
    data: null as unknown,
  },
  queueFilters: [] as unknown[],
  saveCalls: [] as unknown[],
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/admin/categoria-revisar/DeparaCoberturaPanel', () => ({
  DeparaCoberturaPanel: () => createElement('section', { 'data-testid': 'cobertura-panel' }),
}));

vi.mock('@/hooks/products/useCategoryReviewQueue', async (importOriginal) => {
  const real = await importOriginal<typeof ReviewModule>();
  return {
    ...real,
    useCategoryReviewQueue: (filters: unknown) => {
      mocks.queueFilters.push(filters);
      return { ...mocks.queue, refetch: vi.fn() };
    },
    useReviewCategories: () => ({
      isLoading: false,
      error: null,
      data: real.buildCategoryTree(CATEGORIAS),
      refetch: vi.fn(),
    }),
    useReviewSuppliers: () => ({
      data: [
        { id: 's-xbz', name: 'XBZ Brindes' },
        { id: 's-sm', name: 'Só Marcas' },
      ],
    }),
    useSaveProductCategory: () => ({
      mutate: (vars: unknown) => mocks.saveCalls.push(vars),
      isPending: false,
      variables: undefined,
    }),
  };
});

const { default: AdminCategoriaRevisarPage } =
  await import('@/pages/admin/AdminCategoriaRevisarPage');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(MemoryRouter, null, children));
  return render(createElement(AdminCategoriaRevisarPage), { wrapper });
}

const FILA = {
  total: 2,
  items: [
    {
      productId: 'p1',
      sku: 'XBZ-100',
      name: 'Saca-rolhas em ABS',
      supplierName: 'XBZ Brindes',
      imageUrl: 'https://imagedelivery.net/a/b/c',
      categoryId: 'c-bar',
      categoryPath: 'Bar | Cozinha',
      subcategoryCount: 2,
    },
    {
      productId: 'p2',
      sku: 'SM-7',
      name: 'Chaveiro metálico',
      supplierName: 'Só Marcas',
      imageUrl: null,
      categoryId: null,
      categoryPath: null,
      subcategoryCount: 0,
    },
  ],
};

beforeEach(() => {
  mocks.queue = { isLoading: false, isFetching: false, error: null, data: FILA };
  mocks.queueFilters = [];
  mocks.saveCalls = [];
});

describe('buildCategoryTree', () => {
  it('finais = ativas sem filha ativa; embaixo da mãe só as descendentes', () => {
    const tree = buildCategoryTree(CATEGORIAS);
    expect(tree.finals.map((f) => f.id)).toEqual(['c-abr', 'c-tac', 'c-can']);
    expect(tree.finalsUnder('c-bar').map((f) => f.id)).toEqual(['c-abr', 'c-tac']);
    expect(tree.finalsUnder('c-cop').map((f) => f.id)).toEqual(['c-tac']);
    expect(tree.finalsUnder(null)).toHaveLength(3);
  });
});

describe('AdminCategoriaRevisarPage', () => {
  it('mostra uma linha por produto com fornecedor, SKU e categoria atual', () => {
    renderPage();
    expect(screen.getByTestId('page-title-categoria-revisar')).toBeInTheDocument();
    expect(screen.getAllByTestId('revisar-row')).toHaveLength(2);
    expect(screen.getByText('XBZ-100')).toBeInTheDocument();
    expect(screen.getByText('2 subcategorias')).toBeInTheDocument();
    expect(screen.getByText('Sem categoria')).toBeInTheDocument();
    expect(screen.getByTestId('revisar-total')).toHaveTextContent('2 produtos na fila');
  });

  it('mostra o painel de cobertura do de-para acima da fila', () => {
    renderPage();
    const painel = screen.getByTestId('cobertura-panel');
    const tabela = screen.getByTestId('revisar-table');
    expect(painel.compareDocumentPosition(tabela) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('seletor mostra só as finais embaixo da categoria atual e salva a escolha', async () => {
    const user = userEvent.setup();
    renderPage();
    const salvar = screen.getAllByTestId('row-save-button')[0];
    expect(salvar).toBeDisabled();

    await user.click(screen.getAllByTestId('subcategory-picker')[0]);
    const opcoes = await screen.findAllByTestId('subcategory-option');
    expect(opcoes.map((o) => o.textContent)).toEqual([
      'Bar | Cozinha > Abridores',
      'Bar | Cozinha > Copos > Taças',
    ]);
    await user.click(opcoes[0]);

    expect(salvar).toBeEnabled();
    await user.click(salvar);
    expect(mocks.saveCalls[0]).toEqual({
      productId: 'p1',
      oldCategoryId: 'c-bar',
      newCategoryId: 'c-abr',
    });
  });

  it('produto sem categoria vê todas as finais e busca por caminho', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getAllByTestId('subcategory-picker')[1]);
    expect(await screen.findAllByTestId('subcategory-option')).toHaveLength(3);
    await user.type(screen.getByPlaceholderText('Buscar pelo caminho da categoria'), 'papelaria');
    await waitFor(() => expect(screen.getAllByTestId('subcategory-option')).toHaveLength(1));
    expect(screen.getByTestId('subcategory-option')).toHaveTextContent('Papelaria > Canetas');
  });

  it('envia a busca digitada para a consulta da fila', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByTestId('filter-search'), 'caneca');
    await waitFor(
      () =>
        expect(mocks.queueFilters.at(-1)).toMatchObject({
          search: 'caneca',
          supplierId: null,
          page: 0,
        }),
      { timeout: 2000 },
    );
  });

  it('mostra o estado vazio', () => {
    mocks.queue = { ...mocks.queue, data: { total: 0, items: [] } };
    renderPage();
    expect(screen.getByTestId('revisar-empty')).toHaveTextContent(
      'Nenhum produto parado em categoria-mãe',
    );
  });

  it('mostra erro e esqueleto conforme o estado da consulta', async () => {
    mocks.queue = {
      isLoading: false,
      isFetching: false,
      error: new Error('Acesso negado: só administradores revisam categoria de produto.'),
      data: null,
    };
    const { unmount } = renderPage();
    await waitFor(() => expect(screen.getByTestId('revisar-error')).toBeInTheDocument());
    expect(screen.getByText(/Acesso negado/)).toBeInTheDocument();
    unmount();

    mocks.queue = { isLoading: true, isFetching: true, error: null, data: null };
    renderPage();
    expect(screen.getByTestId('revisar-loading')).toBeInTheDocument();
  });

  it('pagina quando a fila passa de uma página', async () => {
    const user = userEvent.setup();
    mocks.queue = { ...mocks.queue, data: { ...FILA, total: 120 } };
    renderPage();
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    await user.click(screen.getByTestId('revisar-next-page'));
    expect(mocks.queueFilters.at(-1)).toMatchObject({ page: 1 });
  });
});
