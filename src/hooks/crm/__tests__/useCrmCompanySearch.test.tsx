import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { invokeCrmBatchMock } = vi.hoisted(() => ({ invokeCrmBatchMock: vi.fn() }));
vi.mock('@/lib/crm-db', () => ({ invokeCrmBatch: invokeCrmBatchMock }));

import {
  buildCrmCnpjTerms,
  buildCrmNameTerms,
  buildCrmSearchQueries,
  matchesCompanyTerm,
  searchCrmCompanies,
  useCrmCompanySearch,
} from '../useCrmCompanySearch';

const row = { id: 'a1', razao_social: 'Associação Zeta', nome_fantasia: null, cnpj: null };

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('busca de cliente no CRM', () => {
  beforeEach(() => {
    invokeCrmBatchMock.mockReset();
  });

  it('procura também a forma acentuada e a sem acento', () => {
    expect(buildCrmNameTerms('associacao')).toEqual(['associacao', 'associação']);
    expect(buildCrmNameTerms('João')).toEqual(['João', 'Joao']);
  });

  it('procura CNPJ com e sem pontuação', () => {
    expect(buildCrmCnpjTerms('12345678')).toEqual(['12345678', '12.345.678']);
    expect(buildCrmCnpjTerms('Loja 123')).toEqual([]);
  });

  it('pede só clientes ativos, nos dois nomes, numa chamada', () => {
    const queries = buildCrmSearchQueries('zeta');
    expect(queries.map((q) => q.search?.column)).toEqual(['nome_fantasia', 'razao_social']);
    expect(queries[0]?.filters).toEqual({ deleted_at: null, is_customer: true });
    expect(queries.length).toBeLessThanOrEqual(10);
  });

  it('junta os resultados sem repetir', async () => {
    invokeCrmBatchMock.mockResolvedValue([
      { success: true, data: { records: [row], count: 1 } },
      { success: true, data: { records: [row], count: 1 } },
    ]);
    const results = await searchCrmCompanies('zeta');
    expect(results).toHaveLength(1);
    expect(results[0]?.name).toBe('Associação Zeta');
  });

  it('falha de uma consulta vira erro, não lista vazia', async () => {
    invokeCrmBatchMock.mockResolvedValue([{ success: false, error: 'timeout' }]);
    await expect(searchCrmCompanies('zeta')).rejects.toThrow('timeout');
  });

  it('filtro local ignora acento', () => {
    expect(matchesCompanyTerm('associacao', ['Associação Zeta'])).toBe(true);
    expect(matchesCompanyTerm('beta', ['Associação Zeta', null])).toBe(false);
  });

  it('não consulta o servidor com menos de 2 letras', () => {
    const { result } = renderHook(() => useCrmCompanySearch('z'), { wrapper });
    expect(result.current.isSearching).toBe(false);
    expect(invokeCrmBatchMock).not.toHaveBeenCalled();
  });

  it('entrega o resultado do servidor depois do debounce', async () => {
    invokeCrmBatchMock.mockResolvedValue([{ success: true, data: { records: [row], count: 1 } }]);
    const { result } = renderHook(() => useCrmCompanySearch('zeta'), { wrapper });
    await waitFor(() => expect(result.current.results).toHaveLength(1));
    expect(result.current.isPending).toBe(false);
  });
});
