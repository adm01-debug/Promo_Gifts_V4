import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a) },
}));

import { parseTecnicaRows, useTecnicaRecomendada } from '../useTecnicaRecomendada';
import { useTecnicaRecomendada } from '../useTecnicaRecomendada';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

const params = { p_n_cores: 1, p_complexidade_arte: 'simples' as const, p_qty: 100 };

describe('useTecnicaRecomendada', () => {
  beforeEach(() => rpc.mockReset());

  it('não chama a RPC sem parâmetros', () => {
    renderHook(() => useTecnicaRecomendada(null), { wrapper });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('mapeia o ranking retornado', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          rank: 1,
          codigo_tabela: 'SER-01',
          nome: 'Silk',
          grupo_tecnica: 'SERIGRAFIA',
          motivo: 'Imbativel para 1 cor',
          alerta: null,
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => useTecnicaRecomendada(params), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('fn_recomendar_tecnica', params);
    expect(result.current.data).toEqual([
      {
        rank: 1,
        codigoTabela: 'SER-01',
        nome: 'Silk',
        grupoTecnica: 'SERIGRAFIA',
        motivo: 'Imbativel para 1 cor',
        alerta: null,
      },
    ]);
  });

  it('resultado vazio vira lista vazia e erro é propagado', async () => {
    rpc.mockResolvedValueOnce({ data: [], error: null });
    const ok = renderHook(() => useTecnicaRecomendada(params), { wrapper });
    await waitFor(() => expect(ok.result.current.isSuccess).toBe(true));
    expect(ok.result.current.data).toEqual([]);

    rpc.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    const bad = renderHook(() => useTecnicaRecomendada({ ...params, p_qty: 5 }), { wrapper });
    await waitFor(() => expect(bad.result.current.isError).toBe(true));
  });
});

describe('parseTecnicaRows', () => {
  it('descarta linhas inválidas e normaliza campos opcionais para null', () => {
    const rows = parseTecnicaRows([
      { rank: 1, codigo_tabela: 'SILK', nome: 'Silk', grupo_tecnica: null, motivo: 'm', alerta: 7 },
      { rank: 'x', codigo_tabela: 'A', nome: 'B' },
      null,
      { rank: 2, codigo_tabela: 'LASER', nome: 'Laser' },
    ]);
    expect(rows).toEqual([
      {
        rank: 1,
        codigoTabela: 'SILK',
        nome: 'Silk',
        grupoTecnica: null,
        motivo: 'm',
        alerta: null,
      },
      {
        rank: 2,
        codigoTabela: 'LASER',
        nome: 'Laser',
        grupoTecnica: null,
        motivo: null,
        alerta: null,
      },
    ]);
    expect(parseTecnicaRows(undefined)).toEqual([]);
  });
});
