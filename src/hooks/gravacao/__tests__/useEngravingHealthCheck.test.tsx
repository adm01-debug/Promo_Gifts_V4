import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const untypedRpc = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: (...a: unknown[]) => untypedRpc(...a) }));

import {
  parseEngravingHealth,
  useEngravingHealthCheck,
} from '@/hooks/gravacao/useEngravingHealthCheck';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

beforeEach(() => vi.clearAllMocks());

describe('parseEngravingHealth', () => {
  it('normaliza o jsonb da RPC', () => {
    const out = parseEngravingHealth({
      status_geral: 'CRITICO',
      alertas: [{ paradoxo: 'P2', severidade: 'CRITICO', descricao: 'd', count: 3, acao: 'a' }],
      funcoes_rpc: { f: true, g: false },
      cobertura: { produtos_ativos: 10, com_tecnica: 4, sem_tecnica: 6, pct_cobertura: 40 },
    });
    expect(out.status_geral).toBe('CRITICO');
    expect(out.alertas[0].count).toBe(3);
    expect(out.funcoes_rpc).toEqual({ f: true, g: false });
    expect(out.cobertura?.pct_cobertura).toBe(40);
  });

  it('status inválido lança', () => {
    expect(() => parseEngravingHealth({ status_geral: 'X' })).toThrow(/inválida/);
    expect(() => parseEngravingHealth(null)).toThrow(/inválida/);
  });

  it('sem alertas/cobertura não quebra', () => {
    const out = parseEngravingHealth({ status_geral: 'SAUDAVEL' });
    expect(out.alertas).toEqual([]);
    expect(out.cobertura).toBeNull();
  });
});

describe('useEngravingHealthCheck', () => {
  it('chama admin_health_check_gravacao', async () => {
    untypedRpc.mockResolvedValue({ data: { status_geral: 'SAUDAVEL' }, error: null });
    const { result } = renderHook(() => useEngravingHealthCheck(), { wrapper });
    await waitFor(() => expect(result.current.data?.status_geral).toBe('SAUDAVEL'));
    expect(untypedRpc).toHaveBeenCalledWith('admin_health_check_gravacao');
  });

  it('42501 vira permissionDenied', async () => {
    untypedRpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Sem permissão' },
    });
    const { result } = renderHook(() => useEngravingHealthCheck(), { wrapper });
    await waitFor(() => expect(result.current.permissionDenied).toBe(true));
  });

  it('desabilitado não chama a RPC', () => {
    renderHook(() => useEngravingHealthCheck(false), { wrapper });
    expect(untypedRpc).not.toHaveBeenCalled();
  });
});
