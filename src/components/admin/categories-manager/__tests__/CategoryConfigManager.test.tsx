import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  categories: vi.fn(),
  withCopy: vi.fn(),
}));

vi.mock('@/hooks/products', () => ({ useExternalCategoriesQuery: () => h.categories() }));
vi.mock('@/hooks/admin/useCategoryCopywriting', () => ({
  useCopywritingCategoryIds: () => h.withCopy(),
}));
vi.mock('../CategoryCopywritingForm', () => ({
  CategoryCopywritingForm: ({ categoryId }: { categoryId: string }) => (
    <div data-testid="copy-form">{categoryId}</div>
  ),
}));
vi.mock('../CategoryMarketingLinksPanel', () => ({
  CategoryMarketingLinksPanel: () => <div data-testid="mkt-panel" />,
}));
vi.mock('../CategoryVariationTypesPanel', () => ({
  CategoryVariationTypesPanel: () => <div data-testid="vt-panel" />,
}));

import { CategoryConfigManager } from '../CategoryConfigManager';

const cats = [
  { id: 'c1', name: 'Canetas', parent_id: null },
  { id: 'c2', name: 'Metal', parent_id: 'c1' },
];

beforeEach(() => {
  h.categories.mockReturnValue({ data: cats, isLoading: false, isError: false, refetch: vi.fn() });
  h.withCopy.mockReturnValue({ isSuccess: true, isError: false, data: new Set(['c1']) });
});

describe('CategoryConfigManager', () => {
  it('lista o caminho da categoria e marca "sem copy" só nas que não têm configuração', () => {
    render(<CategoryConfigManager />);
    expect(screen.getByRole('option', { name: 'Canetas' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Canetas › Metal — sem copy' })).toBeInTheDocument();
  });

  it('ao escolher categoria sem copy mostra o selo e o formulário de copywriting', async () => {
    const user = userEvent.setup();
    render(<CategoryConfigManager />);
    expect(screen.queryByTestId('copy-form')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Categoria'), 'c2');
    expect(screen.getByTestId('badge-sem-copy')).toBeInTheDocument();
    expect(screen.getByTestId('copy-form')).toHaveTextContent('c2');
    expect(screen.getByRole('tab', { name: 'Marketing' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Variações' })).toBeInTheDocument();
  });

  it('busca filtra a lista', async () => {
    const user = userEvent.setup();
    render(<CategoryConfigManager />);
    await user.type(screen.getByLabelText('Buscar categoria'), 'metal');
    expect(screen.queryByRole('option', { name: 'Canetas' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Metal/ })).toBeInTheDocument();
  });

  it('erro ao carregar categorias oferece tentar de novo', () => {
    h.categories.mockReturnValue({ data: [], isLoading: false, isError: true, refetch: vi.fn() });
    render(<CategoryConfigManager />);
    expect(screen.getByTestId('category-config-error')).toBeInTheDocument();
  });
});
