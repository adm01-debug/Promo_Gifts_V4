/**
 * Testes de `parseSystemHealth` e `useSystemHealth`.
 *
 * O ponto critico: quando `fn_system_health_summary()` falha dentro do banco,
 * a RPC devolve `summary: null` + `summary_error`; o hook tem de propagar o
 * erro em vez de entregar um resumo vazio que a tela leria como "tudo ok".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSystemHealth, useSystemHealth } from '../useSystemHealth';

const rpc = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args) as unknown,
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return createElement(QueryClientProvider, { client }, children);
}

const OVERVIEW_OK = {
  generated_at: '2026-12-06T12:00:00+00:00',
  summary_error: null,
  summary: {
    health_checks: { pass: 9, fail: 0, total: 9, healthy: true },
    rls_coverage: { tables_without_rls: 0 },
    backup_tables: { total: 2, exposed: 0 },
    product_variants: { active: 20976, with_restock_date: 1197 },
    products: {
      total_active: 8047,
      ai_enriched: 7254,
      pending_enrichment: 793,
      enrichment_pct: 90.1,
    },
    sales_90d: { products_sold: 0, total_revenue: 0 },
    favorite_lists: { active_lists: 20 },
  },
  checks: [
    { nome: 'tabelas_criticas_existem', resultado: '✅ PASS' },
    { nome: 'rls_coverage_100pct', resultado: '✅ PASS' },
  ],
};

describe('parseSystemHealth', () => {
  it('le o overview completo', () => {
    const parsed = parseSystemHealth(OVERVIEW_OK);
    expect(parsed?.summary?.checks_total).toBe(9);
    expect(parsed?.summary?.saudavel).toBe(true);
    expect(parsed?.summary?.produtos_ativos).toBe(8047);
    expect(parsed?.summary?.enriquecimento_pct).toBeCloseTo(90.1);
    expect(parsed?.summary_error).toBeNull();
    expect(parsed?.checks).toHaveLength(2);
    expect(parsed?.checks[0].ok).toBe(true);
  });

  it('preserva summary_error e deixa summary nulo quando o resumo quebra', () => {
    const parsed = parseSystemHealth({
      generated_at: '2026-12-06T12:00:00+00:00',
      summary: null,
      summary_error: '42P01: relation "public._bkp_kit_dims_20260619" does not exist',
      checks: [{ nome: 'tabelas_criticas_existem', resultado: '✅ PASS' }],
    });
    expect(parsed?.summary).toBeNull();
    expect(parsed?.summary_error).toContain('42P01');
    expect(parsed?.checks).toHaveLength(1);
  });

  it('marca check reprovado como ok=false', () => {
    const parsed = parseSystemHealth({
      generated_at: '',
      summary: null,
      summary_error: null,
      checks: [{ nome: 'indice_parcial_restock', resultado: '❌ FAIL' }],
    });
    expect(parsed?.checks[0].ok).toBe(false);
  });

  it('devolve null para payload que nao e objeto', () => {
    expect(parseSystemHealth(null)).toBeNull();
    expect(parseSystemHealth('erro')).toBeNull();
    expect(parseSystemHealth([1, 2])).toBeNull();
  });

  it('tolera campos ausentes sem lancar', () => {
    const parsed = parseSystemHealth({ summary: {}, checks: 'nao-array' });
    expect(parsed?.generated_at).toBe('');
    expect(parsed?.checks).toEqual([]);
    expect(parsed?.summary?.tabelas_sem_rls).toBe(0);
    expect(parsed?.summary?.saudavel).toBe(false);
  });

  it('converte numeros vindos como string', () => {
    const parsed = parseSystemHealth({
      summary: { products: { total_active: '8047' }, sales_90d: { total_revenue: '1234.56' } },
      checks: [],
    });
    expect(parsed?.summary?.produtos_ativos).toBe(8047);
    expect(parsed?.summary?.faturamento_90d).toBeCloseTo(1234.56);
  });
});

describe('useSystemHealth', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('chama fn_system_health_overview e entrega o parse', async () => {
    rpc.mockResolvedValue({ data: OVERVIEW_OK, error: null });
    const { result } = renderHook(() => useSystemHealth(), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(rpc).toHaveBeenCalledWith('fn_system_health_overview');
    expect(result.current.data?.summary?.variantes_ativas).toBe(20976);
  });

  it('propaga erro da RPC', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'acesso restrito' } });
    const { result } = renderHook(() => useSystemHealth(), { wrapper });
    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
  });
});
