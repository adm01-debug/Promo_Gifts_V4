import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEMO_CLIENT_ID } from '@/lib/bi/demoClient';
import { useBIDossierExport } from '../useBIDossierExport';

const pronto = vi.hoisted(() => () => ({ isLoading: false, isMock: false, categories: [] }));
const biState = vi.hoisted(() => ({ isError: false }));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, profile: null }) }));
vi.mock('@/hooks/crm', () => ({ useCrmCompany: () => ({ data: null, isLoading: false }) }));
vi.mock('@/hooks/bi/useClientBI', () => ({
  useClientBI: () => ({ ...pronto(), isError: biState.isError }),
}));
vi.mock('@/hooks/bi/useClientVsIndustry', () => ({ useClientVsIndustry: pronto }));
vi.mock('@/hooks/bi/useClientAffinity', () => ({ useClientAffinity: pronto }));
vi.mock('@/hooks/bi/useIndustryTrends', () => ({ useIndustryTrends: pronto }));
vi.mock('@/hooks/bi/useClientCategoryAffinity', () => ({ useClientCategoryAffinity: pronto }));
vi.mock('@/hooks/bi/useIndustryCategoryTrends', () => ({ useIndustryCategoryTrends: pronto }));

describe('dossiê BI com dados simulados', () => {
  it('não fica pronto para o cliente de demonstração', () => {
    const { result } = renderHook(() => useBIDossierExport(DEMO_CLIENT_ID));
    expect(result.current.isSimulated).toBe(true);
    expect(result.current.isReady).toBe(false);
  });

  it('cliente real segue liberado', () => {
    const { result } = renderHook(() => useBIDossierExport('cliente-1'));
    expect(result.current.isReady).toBe(true);
  });
});

describe('dossiê BI com consulta que falhou', () => {
  it('não libera a exportação com indicadores zerados', () => {
    biState.isError = true;
    const { result } = renderHook(() => useBIDossierExport('cliente-1'));

    expect(result.current.hasError).toBe(true);
    expect(result.current.isReady).toBe(false);
    biState.isError = false;
  });
});
