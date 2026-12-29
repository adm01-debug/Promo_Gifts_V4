import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const loaded = Array.from({ length: 200 }, (_, i) => ({
  id: `c${i}`,
  razao_social: `Empresa ${i}`,
  nome_fantasia: null,
  title: null,
  cnpj: null,
  logo_url: null,
}));

vi.mock('@/hooks/crm', () => ({
  useCrmCompanies: () => ({ data: loaded, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock('@/hooks/crm/useCrmCompanies', () => ({ CRM_COMPANIES_PAGE: 200 }));
vi.mock('@/hooks/crm/useCrmCompanySearch', () => ({
  matchesCompanyTerm: (term: string, fields: Array<string | null | undefined>) =>
    fields.some((f) => !!f && f.toLowerCase().includes(term.toLowerCase())),
  useCrmCompanySearch: (term: string) => ({
    results:
      term === 'Zeta'
        ? [
            {
              id: 'z99',
              name: 'Zeta Distante',
              razao_social: 'Zeta Distante',
              nome_fantasia: null,
              cnpj: null,
              ramo_atividade: null,
              logo_url: null,
            },
          ]
        : [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/common', () => ({
  useSearchHistory: () => ({
    history: [],
    addToHistory: vi.fn(),
    removeFromHistory: vi.fn(),
    clearHistory: vi.fn(),
  }),
}));
vi.mock('@/hooks/common/usePrefetchOnHover', () => ({ usePrefetchOnHover: () => ({}) }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import ClientsPage from '../ClientsPage';

describe('ClientsPage — busca em toda a carteira', () => {
  it('avisa que a lista é parcial e acha cliente fora dela', () => {
    render(
      <MemoryRouter>
        <ClientsPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/200 primeiros/)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Buscar por nome ou CNPJ...'), {
      target: { value: 'Zeta' },
    });

    expect(screen.getByText('Zeta Distante')).toBeTruthy();
  });
});
