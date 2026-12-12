/**
 * Diálogo do antigo "Excluir": deixa claro que é pedido de desativação que aguarda aprovação.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));

vi.mock('../products/useProductsManager', () => ({
  useProductsManager: () => mocks.state,
}));
vi.mock('../products/BulkImportDialog', () => ({ BulkImportDialog: () => null }));
vi.mock('../products/ProductFiltersBar', () => ({ ProductFiltersBar: () => null }));

import { TooltipProvider } from '@/components/ui/tooltip';
import { ProductsManager } from '../ProductsManager';

const renderManager = () =>
  render(
    <TooltipProvider>
      <ProductsManager />
    </TooltipProvider>,
  );

const PRODUCT = {
  id: 'p-1',
  sku: '95108',
  name: 'Caneca Teste',
  price: 10,
  stock: 5,
  is_active: true,
  images: [],
  colors: [],
};

function baseState(overrides: Record<string, unknown> = {}) {
  return {
    products: [PRODUCT],
    isLoading: false,
    searchTerm: '',
    setSearchTerm: vi.fn(),
    selectedIds: new Set<string>(),
    isBulkUpdating: false,
    currentPage: 1,
    pageSize: 50,
    totalCount: 1,
    totalPages: 1,
    PAGE_SIZE_OPTIONS: [25, 50, 100],
    isDeleteOpen: false,
    setIsDeleteOpen: vi.fn(),
    isImportOpen: false,
    setIsImportOpen: vi.fn(),
    selectedProduct: null,
    stats: { active: 1, inactive: 0, noStock: 0, avgPrice: 10, isPageLevel: true },
    setSelectedIds: vi.fn(),
    advancedFilters: {},
    allOnPageSelected: false,
    someOnPageSelected: false,
    selectedOnPageLabel: '',
    fetchProducts: vi.fn(),
    handleFiltersChange: vi.fn(),
    handlePageChange: vi.fn(),
    handlePageSizeChange: vi.fn(),
    openCreateForm: vi.fn(),
    openEditForm: vi.fn(),
    openDeleteDialog: vi.fn(),
    handleDelete: vi.fn(),
    toggleSelect: vi.fn(),
    toggleSelectAll: vi.fn(),
    clearSelection: vi.fn(),
    handleBulkToggleActive: vi.fn(),
    ...overrides,
  };
}

describe('ProductsManager — pedido de desativação no lugar de Excluir', () => {
  beforeEach(() => {
    mocks.state = baseState();
  });

  it('o botão da linha pede desativação (não fala em excluir)', async () => {
    renderManager();
    const btn = screen.getByTestId('admin-delete-btn');
    expect(btn).toHaveAttribute('aria-label', 'Pedir desativação');
    await userEvent.click(btn);
    expect(mocks.state.openDeleteDialog).toHaveBeenCalledWith(PRODUCT);
  });

  it('o diálogo explica que nada é apagado e que o pedido aguarda aprovação', async () => {
    mocks.state = baseState({ isDeleteOpen: true, selectedProduct: PRODUCT });
    renderManager();

    expect(screen.getByText('Pedir desativação do produto?')).toBeInTheDocument();
    const desc = screen.getByTestId('admin-confirm-delete-dialog-description');
    expect(desc).toHaveTextContent('não será apagado');
    expect(desc).toHaveTextContent('pedido de desativação');
    expect(desc).toHaveTextContent('aguarda aprovação');
    expect(desc).toHaveTextContent('Caneca Teste');
    expect(screen.queryByText(/não pode ser desfeita/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId('admin-confirm-delete-dialog-yes'));
    expect(mocks.state.handleDelete).toHaveBeenCalledTimes(1);
  });
});
