/**
 * Contrato de leitura de fn_capacity_forecast: parâmetro da RPC e normalização do retorno.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));

import { fetchCapacityForecast } from '../useCapacityForecast';

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchCapacityForecast', () => {
  it('chama a RPC com p_days_ahead e devolve as linhas normalizadas', async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          metric: 'products',
          current_value: 8481,
          growth_per_day: '5.33',
          projected_value: 8961,
          projection_date: '2027-03-09',
          status: '✅ OK',
        },
      ],
      error: null,
    });

    const rows = await fetchCapacityForecast(90);

    expect(rpcMock).toHaveBeenCalledWith('fn_capacity_forecast', { p_days_ahead: 90 });
    expect(rows).toHaveLength(1);
    expect(rows[0].growth_per_day).toBeCloseTo(5.33);
  });

  it('retorno vazio vira lista vazia', async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });
    expect(await fetchCapacityForecast(90)).toEqual([]);
  });

  it('propaga o erro da RPC', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(fetchCapacityForecast(90)).rejects.toThrow('permission denied');
  });
});
