import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/components/admin/DiscountApprovalQueue', () => ({
  DiscountApprovalQueue: () => <div data-testid="queue">fila</div>,
}));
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
});