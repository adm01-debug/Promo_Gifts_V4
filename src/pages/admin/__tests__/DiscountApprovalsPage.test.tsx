import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/components/admin/DiscountApprovalQueue', () => ({
  DiscountApprovalQueue: () => <div data-testid="queue">fila</div>,
}));
let isAdmin = true;
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin }) }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import DiscountApprovalsPage from '../DiscountApprovalsPage';

describe('DiscountApprovalsPage', () => {
  it('monta a fila de aprovação e o atalho para limites', () => {
    render(
      <MemoryRouter>
        <DiscountApprovalsPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('queue')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Aprovações de desconto/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Limites por vendedor/i })).toHaveAttribute(
      'href',
      '/admin/limites-desconto',
    );
  });

  it('coordenador não vê o atalho para limites, que é da gestão', () => {
    isAdmin = false;
    render(
      <MemoryRouter>
        <DiscountApprovalsPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('queue')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Limites por vendedor/i })).not.toBeInTheDocument();
  });
});
