import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

interface Call {
  table: string;
  ops: Array<[string, unknown[]]>;
}

const state = vi.hoisted(() => ({
  calls: [] as Call[],
  result: { data: [] as unknown[], error: null as unknown, count: 0 as number | null },
  summary: { data: [] as unknown[], error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const call: Call = { table, ops: [] };
    state.calls.push(call);
    const chain: Record<string, unknown> = {};
    for (const op of ['select', 'order', 'range', 'neq', 'eq', 'gte', 'in', 'limit']) {
      chain[op] = (...args: unknown[]) => {
        call.ops.push([op, args]);
        return chain;
      };
    }
    chain.then = (resolve: (v: unknown) => unknown) => {
      if (table === 'mcp_access_violations') {
        const isSummary = call.ops.some(([op]) => op === 'limit');
        return Promise.resolve(isSummary ? state.summary : state.result).then(resolve);
      }
      return Promise.resolve({ data: [], error: null }).then(resolve);
    };
    return chain;
  };
  return { supabase: { from: builder } };
});

import {
  NOISE_REASON,
  isValidUserId,
  summarizeViolations,
  useMcpViolations,
} from '../useMcpViolations';
import { McpViolationsPanel } from '../McpViolationsPanel';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const row = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  created_at: '2026-11-14T10:00:00Z',
  reason: 'missing_jwt',
  source: 'mcp-keys-issue',
  operation: 'issue',
  user_id: null,
  ip_address: '10.0.0.1',
  target_key_id: null,
  request_id: null,
  user_agent: null,
  ...over,
});

beforeEach(() => {
  state.calls.length = 0;
  state.result = { data: [], error: null, count: 0 };
  state.summary = { data: [], error: null };
});

describe('summarizeViolations', () => {
  it('separa ruído de sinal e ordena IPs por frequência', () => {
    const s = summarizeViolations([
      { reason: NOISE_REASON, ip_address: '1.1.1.1' },
      { reason: NOISE_REASON, ip_address: '1.1.1.1' },
      { reason: 'missing_jwt', ip_address: '2.2.2.2' },
      { reason: 'invalid_jwt', ip_address: null },
    ]);
    expect(s.total24h).toBe(4);
    expect(s.noise24h).toBe(2);
    expect(s.signal24h).toBe(2);
    expect(s.byReason[0]).toEqual({ reason: NOISE_REASON, count: 2 });
    expect(s.topIps[0]).toEqual({ ip: '1.1.1.1', count: 2 });
    expect(s.topIps).toHaveLength(2);
  });

  it('lista vazia gera zeros', () => {
    expect(summarizeViolations([])).toMatchObject({ total24h: 0, noise24h: 0, signal24h: 0 });
  });
});

describe('isValidUserId', () => {
  it('só aceita UUID completo', () => {
    expect(isValidUserId('b0ffa9f7-ddb2-55cd-b799-882b00c3cd18')).toBe(true);
    expect(isValidUserId('abc')).toBe(false);
  });
});

describe('useMcpViolations', () => {
  it('aplica filtros no banco (sinais, período, usuário, paginação)', async () => {
    state.result = { data: [row()], error: null, count: 120 };
    const uid = 'b0ffa9f7-ddb2-55cd-b799-882b00c3cd18';
    const { result } = renderHook(
      () => useMcpViolations({ reason: 'signal', period: '7d', userId: uid, page: 1 }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.total).toBe(120);
    const ops = state.calls.find((c) => c.table === 'mcp_access_violations')!.ops;
    expect(ops).toContainEqual(['neq', ['reason', NOISE_REASON]]);
    expect(ops).toContainEqual(['eq', ['user_id', uid]]);
    expect(ops).toContainEqual(['range', [50, 99]]);
    expect(ops.some(([op]) => op === 'gte')).toBe(true);
  });

  it('propaga erro da consulta', async () => {
    state.result = { data: [], error: new Error('permission denied'), count: null };
    const { result } = renderHook(
      () => useMcpViolations({ reason: 'all', period: 'all', userId: '', page: 0 }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('McpViolationsPanel', () => {
  it('mostra estado vazio', async () => {
    render(<McpViolationsPanel />, { wrapper });
    expect(await screen.findByText(/Nenhuma violação no período/)).toBeTruthy();
  });

  it('lista linhas e resumo de 24h', async () => {
    state.result = { data: [row()], error: null, count: 1 };
    state.summary = {
      data: [{ reason: NOISE_REASON, ip_address: '9.9.9.9' }],
      error: null,
    };
    render(<McpViolationsPanel />, { wrapper });
    expect(await screen.findByTestId('mcp-violation-row')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('mcp-violations-summary').textContent).toMatch(/9\.9\.9\.9/),
    );
  });

  it('mostra erro com botão de nova tentativa', async () => {
    state.result = { data: [], error: new Error('sem acesso'), count: null };
    render(<McpViolationsPanel />, { wrapper });
    expect(await screen.findByText(/Não foi possível carregar/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeTruthy();
  });

  it('avisa quando o UUID do usuário é inválido', async () => {
    render(<McpViolationsPanel />, { wrapper });
    fireEvent.change(screen.getByLabelText('UUID do usuário'), { target: { value: 'abc' } });
    expect(await screen.findByText(/UUID completo/)).toBeTruthy();
  });
});
