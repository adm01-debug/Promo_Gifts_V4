import { describe, expect, it, vi } from 'vitest';

const mockRpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/external-rpc', () => ({ invokeExternalRpc: mockRpc }));

import { fetchOptionForTechnique } from '../simulationPriceFetcher';

const technique = { id: 't1', name: 'Laser', code: 'L1', setup_cost: 0, unit_cost: 0 };
const area = {
  area_id: 'a1',
  technique_name: 'Laser',
  grupo_tecnica: 'LASER',
  cobra_por_cor: false,
  max_colors: 1,
  usa_dimensao: false,
};
const settings = { colors: 1, width: 0, height: 0, positions: 2 };

/** fn_get_customization_price: venda para todos; `custo` so vem para quem pode ver. */
const resposta = (custo: number | null) => ({
  success: true,
  tabela: 'L1',
  quantidade: 100,
  preco_unitario: 6,
  setup_total: 100,
  total_cobrado: 600,
  markup: { markup_pct: 100, custo_unitario: custo, custo_setup_tabela: custo },
});

async function setupDe(custo: number | null) {
  mockRpc.mockResolvedValue(resposta(custo));
  const option = await fetchOptionForTechnique(
    technique as unknown as Parameters<typeof fetchOptionForTechnique>[0],
    settings,
    100,
    20,
    [area] as unknown as Parameters<typeof fetchOptionForTechnique>[4],
  );
  return [option.setupCost, option.totalPersonalizationCost];
}

describe('simulador: setup da gravacao', () => {
  it('sem custo na resposta, mostra o setup de venda e o mesmo total', async () => {
    expect(await setupDe(null)).toEqual([200, 1200]);
  });

  it('com custo na resposta, mantem o setup da tabela', async () => {
    expect(await setupDe(50)).toEqual([100, 1200]);
  });
});
