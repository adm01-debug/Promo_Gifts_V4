import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const inFn = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: () => ({ select: () => ({ in: (...a: unknown[]) => inFn(...a) }) }),
  },
}));

import {
  filterStepUpVerifications,
  parseStepUpAudit,
  stepUpVerificationsToCsv,
  useStepUpVerifications,
} from '../useStepUpVerifications';
import { StepUpVerificationsPanel } from '../StepUpVerificationsPanel';

const RAW = [
  {
    id: 'a1',
    user_id: 'u1',
    action: 'mcp_full_issue',
    event_type: 'verified',
    target_ref: 'key-1',
    ip_address: '10.0.0.1',
    user_agent: 'UA',
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 'a2',
    user_id: 'u2',
    action: null,
    event_type: 'failed',
    target_ref: null,
    ip_address: null,
    user_agent: null,
    created_at: '2026-12-01T09:00:00Z',
  },
];

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  rpc.mockReset();
  inFn.mockReset();
  inFn.mockResolvedValue({
    data: [{ user_id: 'u1', email: 'ana@promo.com', full_name: 'Ana' }],
  });
});

describe('helpers', () => {
  it('parseStepUpAudit tolera entrada inválida', () => {
    expect(parseStepUpAudit(null)).toEqual([]);
    expect(parseStepUpAudit({})).toEqual([]);
    const rows = parseStepUpAudit(RAW);
    expect(rows).toHaveLength(2);
    expect(rows[1].action).toBeNull();
  });

  it('filtra por tipo de evento e por usuário', () => {
    const rows = parseStepUpAudit(RAW).map((r) =>
      r.user_id === 'u1' ? { ...r, actor_email: 'ana@promo.com' } : r,
    );
    expect(filterStepUpVerifications(rows, { userQuery: '', eventType: 'failed' })).toHaveLength(1);
    expect(filterStepUpVerifications(rows, { userQuery: 'ANA@', eventType: 'all' })).toHaveLength(1);
    expect(filterStepUpVerifications(rows, { userQuery: '', eventType: 'all' })).toHaveLength(2);
  });

  it('gera CSV com cabeçalho e escapa aspas', () => {
    const rows = parseStepUpAudit([{ ...RAW[0], user_agent: 'a"b' }]);
    const csv = stepUpVerificationsToCsv(rows);
    expect(csv.split('\n')[0]).toContain('created_at,event_type');
    expect(csv).toContain('"a""b"');
  });
});

describe('useStepUpVerifications', () => {
  it('chama a RPC e enriquece com perfil', async () => {
    rpc.mockResolvedValue({ data: RAW, error: null });
    const { result } = renderHook(() => useStepUpVerifications(null, 100), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('get_step_up_audit', { _user_id: undefined, _limit: 100 });
    expect(result.current.data?.[0].actor_name).toBe('Ana');
    expect(result.current.data?.[1].actor_name).toBeNull();
  });
});

describe('StepUpVerificationsPanel', () => {
  it('mostra linhas', async () => {
    rpc.mockResolvedValue({ data: RAW, error: null });
    render(<StepUpVerificationsPanel />, { wrapper: wrapper() });
    expect(await screen.findByText('mcp_full_issue')).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
  });

  it('mostra estado vazio', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    render(<StepUpVerificationsPanel />, { wrapper: wrapper() });
    expect(await screen.findByText('Nenhuma verificação registrada')).toBeTruthy();
  });

  it('mostra erro com botão de nova tentativa', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    render(<StepUpVerificationsPanel />, { wrapper: wrapper() });
    expect(await screen.findByText('Tentar de novo')).toBeTruthy();
  });
});
