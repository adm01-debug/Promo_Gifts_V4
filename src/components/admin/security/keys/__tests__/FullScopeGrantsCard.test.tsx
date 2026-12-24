import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const state = vi.hoisted(() => ({
  isDev: true,
  roleLoading: false,
  rpc: { data: [] as unknown, error: null as unknown },
  rpcCalls: 0,
}));

vi.mock('../useCanGrantMcpFull', () => ({
  useCanGrantMcpFull: () => ({ canGrant: state.isDev, loading: state.roleLoading }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: () => {
      state.rpcCalls += 1;
      return Promise.resolve(state.rpc);
    },
    from: () => ({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: [{ user_id: 'u1', email: 'dev@promo.com' }],
            error: null,
          }),
      }),
    }),
  },
}));

import { FullScopeGrantsCard } from '../FullScopeGrantsCard';
import { parseFullScopeGrants } from '../useFullScopeGrants';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  state.isDev = true;
  state.roleLoading = false;
  state.rpc = { data: [], error: null };
  state.rpcCalls = 0;
});

describe('parseFullScopeGrants', () => {
  it('ignora lixo e ordena do mais recente ao mais antigo', () => {
    const out = parseFullScopeGrants([
      { user_id: 'a', granted_at: '2026-01-01T00:00:00Z', reason: 'x', granted_by: null },
      { user_id: 'b', granted_at: '2026-06-01T00:00:00Z' },
      { nope: true },
      null,
    ]);
    expect(out.map((g) => g.user_id)).toEqual(['b', 'a']);
  });

  it('retorna vazio quando não é array', () => {
    expect(parseFullScopeGrants(null)).toEqual([]);
    expect(parseFullScopeGrants({})).toEqual([]);
  });
});

describe('FullScopeGrantsCard', () => {
  it('não chama a RPC para quem não é dev', async () => {
    state.isDev = false;
    render(<FullScopeGrantsCard />, { wrapper });
    expect(await screen.findByTestId('full-scope-grants-restricted')).toBeTruthy();
    expect(state.rpcCalls).toBe(0);
  });

  it('mostra estado vazio', async () => {
    render(<FullScopeGrantsCard />, { wrapper });
    expect(await screen.findByText(/Nenhum concedente cadastrado/)).toBeTruthy();
  });

  it('lista concedentes com e-mail resolvido', async () => {
    state.rpc = {
      data: [
        { user_id: 'u1', granted_by: null, granted_at: '2026-06-01T10:00:00Z', reason: 'dono' },
      ],
      error: null,
    };
    render(<FullScopeGrantsCard />, { wrapper });
    await waitFor(() => expect(screen.getByTestId('full-scope-grants-list')).toBeTruthy());
    expect(screen.getByText('dev@promo.com')).toBeTruthy();
    expect(screen.getByText(/dono/)).toBeTruthy();
  });

  it('mostra erro com nova tentativa', async () => {
    state.rpc = { data: null, error: new Error('403') };
    render(<FullScopeGrantsCard />, { wrapper });
    expect(await screen.findByText(/Não foi possível carregar a lista/)).toBeTruthy();
  });
});
