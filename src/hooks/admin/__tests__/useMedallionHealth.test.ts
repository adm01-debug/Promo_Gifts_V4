/**
 * Contrato de leitura de fn_dev_medallion_health: as chaves novas (regressions, history) da
 * migration 20261209080001 são normalizadas e um payload antigo não quebra a tela.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));

import { fetchMedallionHealth } from '../useMedallionHealth';

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchMedallionHealth', () => {
  it('chama a RPC dev e normaliza regressions e history', async () => {
    rpcMock.mockResolvedValue({
      data: {
        coverage: [{ fornecedor: 'XBZ', camada: 'ouro' }],
        progress: [],
        regressions: [
          {
            fornecedor: 'XBZ',
            camada: 'ouro',
            metrica: 'ncm',
            maximo_7d: '99.0',
            atual: '95.5',
            queda_pp: '3.5',
          },
        ],
        history: [{ dia: '2026-12-09', camada: 'ouro', cobertura_media: '92.4' }],
      },
      error: null,
    });

    const health = await fetchMedallionHealth();

    expect(rpcMock).toHaveBeenCalledWith('fn_dev_medallion_health');
    expect(health.coverage).toHaveLength(1);
    expect(health.regressions).toEqual([
      {
        fornecedor: 'XBZ',
        camada: 'ouro',
        metrica: 'ncm',
        maximo_7d: 99,
        atual: 95.5,
        queda_pp: 3.5,
      },
    ]);
    expect(health.history).toEqual([{ dia: '2026-12-09', camada: 'ouro', cobertura_media: 92.4 }]);
  });

  it('payload anterior à migration (sem regressions/history) vira listas vazias', async () => {
    rpcMock.mockResolvedValue({ data: { coverage: [], progress: [] }, error: null });
    const health = await fetchMedallionHealth();
    expect(health.regressions).toEqual([]);
    expect(health.history).toEqual([]);
  });

  it('propaga o erro da RPC (ex.: 42501 para quem não é dev)', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'forbidden: requer papel dev' } });
    await expect(fetchMedallionHealth()).rejects.toThrow('forbidden: requer papel dev');
  });
});
