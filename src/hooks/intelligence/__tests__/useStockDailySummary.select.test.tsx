/**
 * A consulta de histórico diário não pode pedir coluna de custo.
 *
 * Depois da migration 20261207012000 o papel `authenticated` perde o SELECT de
 * tabela em `stock_daily_summary` e recebe GRANT só nas colunas de negócio. Um
 * `select=*` (o padrão do dbInvoke quando `select` não vem) passaria a devolver
 * 42501 e o gráfico de estoque morreria para todo mundo.
 */
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ dbInvoke: vi.fn() }));

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: (args: unknown) => h.dbInvoke(args),
}));

import { useStockDailySummary } from '../useStockHistory';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useStockDailySummary', () => {
  beforeEach(() => {
    h.dbInvoke.mockReset();
    h.dbInvoke.mockResolvedValue({ records: [] });
  });

  it('manda select explícito, sem nenhuma coluna de custo', async () => {
    renderHook(() => useStockDailySummary('22222222-2222-2222-2222-222222222222', 30), {
      wrapper,
    });

    await waitFor(() => expect(h.dbInvoke).toHaveBeenCalled());

    const select = h.dbInvoke.mock.calls[0]?.[0]?.select as string | undefined;
    expect(typeof select).toBe('string');
    expect(select).not.toBe('*');
    expect(select).not.toMatch(/cost/);
    expect(select).not.toMatch(/price/);
    expect(select).toContain('stock_close');
    expect(select).toContain('summary_date');
  });
});
