import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminDatasComemorativasPage from '../AdminDatasComemorativasPage';
import type * as CurationHooks from '@/hooks/admin/useCommemorativeDateCuration';

const m = vi.hoisted(() => ({ isAdmin: false }));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAdmin: m.isAdmin, user: { id: 'u1' } }),
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/admin/products/ProductSearchPicker', () => ({
  ProductSearchPicker: () => <div data-testid="picker" />,
}));
vi.mock('@/hooks/admin/useCommemorativeDateCuration', async (orig) => {
  const actual = await orig<typeof CurationHooks>();
  const ok = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: vi.fn() });
  return {
    ...actual,
    useCurationDates: () =>
      ok([
        {
          id: 'd1',
          name: 'Dia das Mães',
          slug: 'dia-maes',
          date_day: 10,
          date_month: 5,
          is_active: true,
        },
      ]),
    useCurationColorGroups: () => ok([{ id: 'g1', name: 'Rosa', hex_code: '#ff69b4' }]),
    useCurationDateColors: () =>
      ok([
        {
          id: 'c1',
          color_group_id: 'g0',
          color_name: 'Vermelho',
          color_hex: '#f00',
          is_primary: true,
          match_score: 90,
        },
      ]),
    useCurationExclusions: () => ok([]),
    useCurationMutations: () => ({
      saveColor: { isPending: false, mutate: vi.fn() },
      removeColor: { isPending: false, mutate: vi.fn() },
      addExclusion: { isPending: false, mutate: vi.fn() },
      removeExclusion: { isPending: false, mutate: vi.fn() },
    }),
  };
});

describe('AdminDatasComemorativasPage', () => {
  beforeEach(() => {
    m.isAdmin = false;
  });

  it('não-admin vê as cores mas não vê botões de escrita', () => {
    render(<AdminDatasComemorativasPage />);
    expect(screen.getByText('Vermelho')).toBeInTheDocument();
    expect(screen.getByText('Primária')).toBeInTheDocument();
    expect(screen.getByText(/Somente leitura/)).toBeInTheDocument();
    expect(screen.queryByText('Adicionar')).toBeNull();
    expect(screen.queryByLabelText('Remover Vermelho')).toBeNull();
  });

  it('admin vê o formulário de nova cor e o botão de remover', () => {
    m.isAdmin = true;
    render(<AdminDatasComemorativasPage />);
    expect(screen.getByText('Adicionar')).toBeInTheDocument();
    expect(screen.getByLabelText('Remover Vermelho')).toBeInTheDocument();
    expect(screen.queryByText(/Somente leitura/)).toBeNull();
  });
});
