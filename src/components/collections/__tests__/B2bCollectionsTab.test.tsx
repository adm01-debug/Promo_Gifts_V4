import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { B2bCollectionsTab } from '../B2bCollectionsTab';
import type * as B2bHooks from '@/hooks/collections/useB2bCollections';

const m = vi.hoisted(() => ({
  isAdmin: false,
  list: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: m.isAdmin }) }));
vi.mock('@/contexts/OrganizationContext', () => ({
  useOrganization: () => ({ currentOrg: { id: 'org' } }),
}));
vi.mock('@/hooks/collections/useB2bCollections', async (orig) => {
  const actual = await orig<typeof B2bHooks>();
  return {
    ...actual,
    useB2bCollections: (includeHidden: boolean) => m.list(includeHidden),
    useB2bCollectionMutations: () => ({
      createCollection: { isPending: false, mutateAsync: vi.fn() },
      updateCollection: { isPending: false, mutate: vi.fn(), mutateAsync: vi.fn() },
      deleteCollection: { isPending: false, mutateAsync: vi.fn() },
    }),
  };
});

const COLLECTIONS = [
  {
    id: 'a1b2c3d4-0001-0000-0000-000000000001',
    name: 'Novidades',
    slug: 'novidades',
    description: null,
    image_url: null,
    is_public: true,
    is_featured: true,
    display_order: 0,
    product_count: 261,
  },
  {
    id: 'c2',
    name: 'Natal 2026',
    slug: 'natal-2026',
    description: 'Fim de ano',
    image_url: null,
    is_public: false,
    is_featured: false,
    display_order: 1,
    product_count: 1,
  },
];

function renderTab() {
  return render(
    <MemoryRouter>
      <B2bCollectionsTab />
    </MemoryRouter>,
  );
}

describe('B2bCollectionsTab', () => {
  beforeEach(() => {
    m.isAdmin = false;
    m.list.mockReset();
  });

  it('vendedor vê cards com destaque e contagem, sem controles de gestão', () => {
    m.list.mockReturnValue({ data: [COLLECTIONS[0]], isLoading: false, isError: false });
    renderTab();
    expect(m.list).toHaveBeenCalledWith(false);
    expect(screen.getByText('Novidades')).toBeInTheDocument();
    expect(screen.getByText('Destaque')).toBeInTheDocument();
    expect(screen.getByText('261 produtos')).toBeInTheDocument();
    expect(screen.queryByText('Nova coleção Promo')).toBeNull();
  });

  it('admin vê ocultas e controles; coleção dinâmica não tem botão excluir', () => {
    m.isAdmin = true;
    m.list.mockReturnValue({ data: COLLECTIONS, isLoading: false, isError: false });
    renderTab();
    expect(m.list).toHaveBeenCalledWith(true);
    expect(screen.getByText('Nova coleção Promo')).toBeInTheDocument();
    expect(screen.getByText('Oculta')).toBeInTheDocument();
    expect(screen.getByText('Sincronizada')).toBeInTheDocument();
    expect(screen.getByText('1 produto')).toBeInTheDocument();
    expect(screen.queryByLabelText('Excluir Novidades')).toBeNull();
    expect(screen.getByLabelText('Excluir Natal 2026')).toBeInTheDocument();
  });

  it('estado vazio, carregando e erro', () => {
    m.list.mockReturnValue({ data: [], isLoading: false, isError: false });
    const { unmount } = renderTab();
    expect(screen.getByText('Nenhuma coleção Promo disponível')).toBeInTheDocument();
    unmount();

    m.list.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const loading = renderTab();
    expect(screen.getByTestId('b2b-collections-loading')).toBeInTheDocument();
    loading.unmount();

    m.list.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    renderTab();
    expect(screen.getByText('Não foi possível carregar as coleções Promo')).toBeInTheDocument();
  });
});
