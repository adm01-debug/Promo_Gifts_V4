import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_CLIENT_ID } from '@/lib/bi/demoClient';
import { useCrmCompanies, useCrmCompany } from '../useCrmCompanies';
import { useSegmentosPorRamo } from '../useRamoAtividadeFilho';

const crm = vi.hoisted(() => ({
  selectCrm: vi.fn(),
  selectCrmById: vi.fn(),
  searchCrm: vi.fn(),
  invokeCrmDb: vi.fn(),
}));
const getSegmentosPorRamo = vi.hoisted(() => vi.fn());
vi.mock('@/lib/crm-db', () => crm);
vi.mock('@/services/ramoAtividadeService', () => ({
  ramoAtividadeService: { getSegmentosPorRamo },
}));

const render = <T,>(hook: () => T) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
};

describe('hooks do CRM', () => {
  beforeEach(() => {
    Object.values(crm).forEach((mock) => mock.mockReset().mockResolvedValue([]));
    getSegmentosPorRamo.mockReset().mockResolvedValue({ segmentos: [] });
  });

  it('lista exclui apagados e leva o ramo como filtro', async () => {
    const { result } = render(() => useCrmCompanies({ ramo_atividade: 'Saúde' }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(crm.selectCrm).toHaveBeenCalledWith(
      'companies',
      expect.objectContaining({ filters: { ramo_atividade: 'Saúde', deleted_at: null } }),
    );
  });

  it('com texto usa a busca, não a lista', async () => {
    const { result } = render(() => useCrmCompanies({ search: 'acme' }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(crm.searchCrm).toHaveBeenCalledWith(
      'companies',
      'razao_social',
      'acme',
      expect.objectContaining({ limit: 200 }),
    );
    expect(crm.selectCrm).not.toHaveBeenCalled();
  });

  it('cliente de demonstração não consulta o CRM', async () => {
    const { result } = render(() => useCrmCompany(DEMO_CLIENT_ID));

    await waitFor(() => expect(result.current.data?.id).toBe(DEMO_CLIENT_ID));
    expect(crm.selectCrmById).not.toHaveBeenCalled();
  });

  it('segmentos sem ramo escolhido não são buscados', async () => {
    render(() => useSegmentosPorRamo(undefined));
    const { result } = render(() => useSegmentosPorRamo('ramo-1'));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getSegmentosPorRamo).toHaveBeenCalledOnce();
    expect(getSegmentosPorRamo).toHaveBeenCalledWith('ramo-1', true);
  });
});
