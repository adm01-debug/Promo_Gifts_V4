import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import KitTemplatesAdminPage from '../KitTemplatesAdminPage';

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  upsert: vi.fn(() => Promise.resolve('new-id')),
  saveOrder: vi.fn(),
  templates: [] as Array<Record<string, unknown>>,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => h.navigate,
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'admin-1' }, isAdmin: true }),
}));
vi.mock('@/hooks/admin/useKitSourceKits', () => ({
  useKitSourceKits: () => ({ data: [], isError: false }),
}));
vi.mock('@/hooks/admin', () => ({
  useAdminKitTemplates: () => ({
    templates: h.templates,
    isLoading: false,
    upsert: h.upsert,
    isUpserting: false,
    remove: vi.fn(),
    toggleActive: vi.fn(),
    canReorder: true,
    saveOrder: h.saveOrder,
  }),
}));

const template = (id: string, name: string, items: unknown[]) => ({
  id,
  name,
  description: null,
  category: 'Geral',
  color: '#3B82F6',
  icon: 'Package',
  tag: null,
  cover_image_url: null,
  box_data: null,
  items_data: items,
  personalization_data: {},
  total_price: 10,
  volume_usage_percent: 0,
  usage_count: 0,
  is_active: true,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.templates = [template('a', 'Primeiro', [{ id: 'i' }]), template('b', 'Vazio', [])];
});

describe('KitTemplatesAdminPage', () => {
  it('cria destaque do zero, inativo, e abre o montador nele', async () => {
    render(<KitTemplatesAdminPage />);
    fireEvent.click(screen.getByRole('button', { name: /Novo destaque/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Boas-vindas' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar e montar itens/ }));

    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith('/montar-kit?template=new-id'));
    expect(h.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Boas-vindas',
        is_active: false,
        items_data: [],
        cover_image_url: null,
      }),
    );
  });

  it('reordena e avisa o destaque sem itens', () => {
    render(<KitTemplatesAdminPage />);
    expect(screen.getByText('Sem itens: não aparece para os vendedores.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Subir Vazio' }));
    expect(h.saveOrder).toHaveBeenCalledWith({ ids: ['b', 'a'], userId: 'admin-1' });
  });
});
