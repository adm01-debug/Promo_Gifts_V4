import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import RlsDenialsAdminPage from '../RlsDenialsAdminPage';

const chamadas = vi.hoisted(() => [] as { select: string; filtros: string[] }[]);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const chamada = { select: '', filtros: [] as string[] };
      chamadas.push(chamada);
      const q = {
        select: (colunas: string) => {
          chamada.select = colunas;
          return q;
        },
        gte: () => q,
        order: () => q,
        eq: (coluna: string) => {
          chamada.filtros.push(coluna);
          return q;
        },
        ilike: () => q,
        limit: () => Promise.resolve({ data: [], error: null }),
      };
      return q;
    },
  },
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

describe('/admin/rls-denials — filtro de tabela', () => {
  it('busca a lista de tabelas em consulta própria, sem os filtros da tela', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <RlsDenialsAdminPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(chamadas.some((c) => c.select === 'table_name')).toBe(true));
    expect(chamadas.find((c) => c.select === 'table_name')?.filtros).toEqual([]);
  });
});
