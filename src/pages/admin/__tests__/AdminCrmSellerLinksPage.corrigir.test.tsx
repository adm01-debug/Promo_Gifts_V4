/**
 * Corrigir o vínculo de um usuário sem e-mail no perfil grava pelo id do usuário.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminCrmSellerLinksPage from '../AdminCrmSellerLinksPage';

const mutate = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/hooks/admin/useCrmSellerLinks', () => ({
  useCrmSellerLinks: () => ({
    data: [
      {
        auth_user_id: '11111111-2222-3333-4444-555555555555',
        crm_seller_id: 10,
        link_source: 'manual',
        created_at: null,
        full_name: 'Vendedora',
        email: null,
      },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  }),
  useLinkCrmSeller: () => ({ mutate, isPending: false }),
  useUnlinkCrmSeller: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe('AdminCrmSellerLinksPage — corrigir sem e-mail', () => {
  it('salva a correção pelo id do usuário', () => {
    render(<AdminCrmSellerLinksPage />);
    fireEvent.click(screen.getByRole('button', { name: /corrigir/i }));
    fireEvent.change(screen.getByLabelText('Id do vendedor no CRM'), { target: { value: '42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    expect(mutate).toHaveBeenCalledWith(
      { authUserId: '11111111-2222-3333-4444-555555555555', email: '', sellerId: 42 },
      expect.anything(),
    );
  });
});
