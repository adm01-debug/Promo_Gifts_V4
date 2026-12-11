import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createElement } from 'react';

const mocks = vi.hoisted(() => ({ isAdmin: true }));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));
vi.mock('@/components/admin/packaging/PackagingLinkDialog', () => ({
  PackagingLinkDialog: ({ produto }: { produto: { sku: string } | null }) =>
    produto ? createElement('div', { 'data-testid': 'dialogo-vinculo' }, produto.sku) : null,
}));
vi.mock('@/hooks/products/usePackagingCoverage', () => ({
  usePackagingHealth: () => ({ data: null, isLoading: false, isError: false, error: null }),
  usePackagingCoverage: () => ({
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    data: { produtos_ativos: 10, com_opcao: 5, sem_opcao: 5, sem_medida: 0, embalagens: [] },
  }),
  usePackagingGaps: () => ({
    isLoading: false,
    isError: false,
    data: [
      {
        id: 'p-1',
        sku: 'BN10P',
        name: 'Boné',
        fornecedor: 'Asia',
        dimensoes: null,
        height_cm: 10,
        width_cm: 10,
        length_cm: 10,
        weight_g: 90,
      },
    ],
  }),
}));

const { default: AdminEmbalagensPage } = await import('@/pages/admin/AdminEmbalagensPage');

function renderPage() {
  render(createElement(MemoryRouter, null, createElement(AdminEmbalagensPage)));
}

beforeEach(() => {
  mocks.isAdmin = true;
});

describe('AdminEmbalagensPage — vincular caixa', () => {
  it('admin vê o botão e abre o diálogo com o produto da linha', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('vincular-caixa'));
    expect(screen.getByTestId('dialogo-vinculo')).toHaveTextContent('BN10P');
  });

  it('quem não é admin não vê o botão', () => {
    mocks.isAdmin = false;
    renderPage();
    expect(screen.queryByTestId('vincular-caixa')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir produto' })).toBeInTheDocument();
  });
});
