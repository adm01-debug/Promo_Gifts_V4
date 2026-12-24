import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  auth: { isAuthenticated: true, isAdmin: false },
  query: {
    isLoading: false,
    isError: false,
    data: [] as unknown[],
    refetch: vi.fn(),
  },
  opcoes: [] as unknown[],
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/hooks/products/useCompatiblePackagings', async () => {
  const real = await vi.importActual('@/hooks/products/useCompatiblePackagings');
  return {
    ...real,
    useCompatiblePackagings: (id: string, opts: unknown) => {
      mocks.opcoes.push([id, opts]);
      return mocks.query;
    },
  };
});

const { CompatiblePackagingsList, fitLabel } =
  await import('@/components/products/CompatiblePackagingsList');

function renderList() {
  return render(
    <MemoryRouter>
      <CompatiblePackagingsList productId="p1" />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.auth.isAuthenticated = true;
  mocks.auth.isAdmin = false;
  mocks.query.isLoading = false;
  mocks.query.isError = false;
  mocks.query.data = [];
  mocks.opcoes.length = 0;
});

describe('CompatiblePackagingsList', () => {
  it('lista na ordem recebida com selos, ajuste, folga e preço', () => {
    mocks.query.data = [
      {
        packaging_id: 'k1',
        sku: 'CX-1',
        name: 'Caixa A',
        price: 4.5,
        fit_rating: 'tight',
        gap_min_mm: 3,
        same_supplier: true,
        recommended: true,
      },
      {
        packaging_id: 'k2',
        sku: 'CX-2',
        name: 'Caixa B',
        price: 2,
        fit_rating: 'loose',
        gap_min_mm: 20,
        same_supplier: false,
        recommended: false,
      },
    ];
    renderList();
    const linhas = screen.getAllByTestId('embalagem-compativel');
    expect(linhas).toHaveLength(2);
    expect(linhas[0].textContent).toContain('Caixa A');
    expect(linhas[0].textContent).toContain('Recomendada');
    expect(linhas[0].textContent).toContain('Mesma fornecedora');
    expect(linhas[0].textContent).toContain('Ajuste: Justa');
    expect(linhas[0].textContent).toContain('folga 3 mm');
    expect(linhas[0].textContent).toMatch(/R\$\s?4,50/);
    expect(linhas[1].textContent).toContain('Ajuste: Folgada');
    expect(linhas[1].textContent).not.toContain('Recomendada');
  });

  it('não habilita a busca para usuário anônimo', () => {
    mocks.auth.isAuthenticated = false;
    renderList();
    expect(mocks.opcoes[0]).toEqual(['p1', { limit: 10, enabled: false }]);
  });

  it('estado de carregamento', () => {
    mocks.query.isLoading = true;
    renderList();
    expect(screen.getByTestId('embalagens-compativeis-loading')).toBeTruthy();
  });

  it('estado de erro com nova tentativa', () => {
    mocks.query.isError = true;
    renderList();
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível');
    screen.getByRole('button', { name: /tentar de novo/i }).click();
    expect(mocks.query.refetch).toHaveBeenCalled();
  });

  it('vazio: mensagem; link para /admin/embalagens só para admin', () => {
    const { unmount } = renderList();
    expect(screen.getByTestId('embalagens-compativeis-vazio').textContent).toContain(
      'Sem caixa compatível cadastrada',
    );
    expect(screen.queryByRole('link')).toBeNull();
    unmount();

    mocks.auth.isAdmin = true;
    renderList();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/embalagens');
  });
});

describe('fitLabel', () => {
  it('traduz tight/good/loose e ignora desconhecido', () => {
    expect(fitLabel('good')).toBe('Boa');
    expect(fitLabel('too_tight')).toBeNull();
    expect(fitLabel(null)).toBeNull();
  });
});
