import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, updateEq } = vi.hoisted(() => ({
  state: {
    companies: [] as unknown[],
    quoteRow: null as { issuer_company_id: string | null } | null,
    updateError: null as unknown,
  },
  updateEq: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'issuer_companies') {
        return {
          select: () => ({
            order: () => ({ order: () => Promise.resolve({ data: state.companies, error: null }) }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: state.quoteRow, error: null }) }),
        }),
        update: (payload: unknown) => ({
          eq: (...args: unknown[]) => {
            updateEq(payload, ...args);
            return Promise.resolve({ error: state.updateError });
          },
        }),
      };
    },
  },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));

import { useQuoteIssuerCompany } from '../useQuoteIssuerCompany';

// Dados de teste (não são empresas reais da Promo).
const COMPANY = { id: 'c1', legal_name: 'Empresa Teste Ltda', cnpj: '12345678000195' };

describe('useQuoteIssuerCompany (DD-133)', () => {
  beforeEach(() => {
    updateEq.mockReset();
    state.companies = [COMPANY];
    state.quoteRow = { issuer_company_id: null };
    state.updateError = null;
  });

  it('sem empresa escolhida: issuer é null (rodapé sem CNPJ)', async () => {
    const { result } = renderHook(() => useQuoteIssuerCompany('q1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.companies).toHaveLength(1);
    expect(result.current.selectedId).toBeNull();
    expect(result.current.issuer).toBeNull();
  });

  it('com empresa gravada no orçamento: issuer traz razão social e CNPJ', async () => {
    state.quoteRow = { issuer_company_id: 'c1' };
    const { result } = renderHook(() => useQuoteIssuerCompany('q1'));
    await waitFor(() => expect(result.current.issuer).not.toBeNull());
    expect(result.current.issuer).toEqual({
      legalName: 'Empresa Teste Ltda',
      cnpj: '12345678000195',
    });
  });

  it('escolher e limpar grava issuer_company_id no orçamento', async () => {
    const { result } = renderHook(() => useQuoteIssuerCompany('q1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.onChange('c1');
    });
    expect(updateEq).toHaveBeenLastCalledWith({ issuer_company_id: 'c1' }, 'id', 'q1');
    expect(result.current.issuer?.cnpj).toBe('12345678000195');

    await act(async () => {
      await result.current.onChange(null);
    });
    expect(updateEq).toHaveBeenLastCalledWith({ issuer_company_id: null }, 'id', 'q1');
    expect(result.current.issuer).toBeNull();
  });

  it('falha ao gravar volta à escolha anterior', async () => {
    state.updateError = new Error('rls');
    const { result } = renderHook(() => useQuoteIssuerCompany('q1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.onChange('c1');
    });
    expect(result.current.selectedId).toBeNull();
    expect(result.current.issuer).toBeNull();
  });

  it('sem id de orçamento não consulta nada', () => {
    const { result } = renderHook(() => useQuoteIssuerCompany(undefined));
    expect(result.current.issuer).toBeNull();
    expect(result.current.companies).toEqual([]);
  });
});
