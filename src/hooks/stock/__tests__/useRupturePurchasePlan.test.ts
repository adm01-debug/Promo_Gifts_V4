import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  RUPTURE_ITEMS_PAGE_SIZE,
  formatBRL,
  mapConfidenceRow,
  mapItemRow,
  mapPlanRow,
  supplierRanking,
  totalsByLevel,
  usePurchasePlan,
  useRuptureConfidenceAudit,
  useRuptureItemsByLevel,
  type PurchasePlanRow,
} from '../useRupturePurchasePlan';

const untypedRpc = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => untypedRpc(...args),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

type QueryLike<T> = { queryFn: () => Promise<T>; enabled?: boolean; queryKey: unknown[] };

function plano(over: Partial<PurchasePlanRow> = {}): PurchasePlanRow {
  return {
    supplierId: 's1',
    supplierName: 'XBZ Brindes',
    nivel: 'CRÍTICO',
    totalSkus: 891,
    totalGapUnidades: 1534144,
    valorCompra: 14793885.62,
    piorCobertura: 0.4,
    maiorEma: 926.6,
    skusComAnomalia: 160,
    avgScore: 70,
    maxScore: 99,
    ...over,
  };
}

beforeEach(() => {
  untypedRpc.mockReset();
});

describe('mapPlanRow', () => {
  it('traduz numeric vindo como string', () => {
    const r = mapPlanRow({
      supplier_id: 'abc',
      supplier_name: 'Só Marcas',
      nivel_alerta: 'CRÍTICO',
      total_skus: '61',
      total_gap_unidades: '60738',
      valor_compra_estimado_r: '4810679.39',
      skus_com_anomalia: '39',
    });
    expect(r.valorCompra).toBeCloseTo(4810679.39, 2);
    expect(r.totalSkus).toBe(61);
    expect(r.supplierName).toBe('Só Marcas');
  });
  it('nao quebra sem fornecedor', () => {
    const r = mapPlanRow({});
    expect(r.supplierName).toBe('Sem fornecedor');
    expect(r.valorCompra).toBe(0);
    expect(r.supplierId).toBeNull();
  });
});

describe('mapConfidenceRow / mapItemRow', () => {
  it('traduz a auditoria de confianca', () => {
    const c = mapConfidenceRow({
      supplier_name: 'XBZ Brindes',
      nivel_alerta: 'CRÍTICO',
      confidence_level: 'baixa',
      total_vss: '100',
      insuficiente: '40',
      pct_confianca_alta_media: '35.5',
    });
    expect(c.totalVss).toBe(100);
    expect(c.pctAltaMedia).toBe(35.5);
  });
  it('traduz o item e a flag de pico', () => {
    const i = mapItemRow({
      vss_id: 'v1',
      supplier_name: 'XBZ',
      supplier_sku: 'SKU-1',
      nivel_alerta: 'CRÍTICO',
      gap_unidades: '1200',
      cobertura_dias: '0.4',
      anomalia_spike: true,
      confidence_level: 'media',
    });
    expect(i.gapUnidades).toBe(1200);
    expect(i.anomaliaSpike).toBe(true);
    expect(i.confidenceLevel).toBe('media');
  });
});

describe('totalsByLevel', () => {
  it('soma por nivel e conta fornecedores', () => {
    const totais = totalsByLevel([
      plano(),
      plano({
        supplierId: 's2',
        supplierName: 'Só Marcas',
        valorCompra: 4810679.39,
        totalSkus: 61,
      }),
      plano({ nivel: 'ALERTA', valorCompra: 1935542.17, totalSkus: 204 }),
    ]);
    const critico = totais.find((t) => t.nivel === 'CRÍTICO');
    expect(critico?.fornecedores).toBe(2);
    expect(critico?.valorCompra).toBeCloseTo(19604565.01, 2);
    expect(critico?.totalSkus).toBe(952);
  });
  it('marca RUPTURA como sem sinal de demanda', () => {
    const totais = totalsByLevel([plano({ nivel: 'RUPTURA', valorCompra: 91225.65 })]);
    expect(totais[0].temSinalDeDemanda).toBe(false);
  });
  it('ordena critico antes de alerta e ruptura no fim', () => {
    const totais = totalsByLevel([
      plano({ nivel: 'RUPTURA' }),
      plano({ nivel: 'ALERTA' }),
      plano({ nivel: 'CRÍTICO' }),
    ]);
    expect(totais.map((t) => t.nivel)).toEqual(['CRÍTICO', 'ALERTA', 'RUPTURA']);
  });
});

describe('supplierRanking', () => {
  it('ordena pelo dinheiro e joga RUPTURA para o fim', () => {
    const r = supplierRanking([
      plano({ nivel: 'RUPTURA', valorCompra: 99999999 }),
      plano({ nivel: 'ALERTA', valorCompra: 1000 }),
      plano({ nivel: 'CRÍTICO', valorCompra: 2000 }),
    ]);
    expect(r.map((x) => x.nivel)).toEqual(['CRÍTICO', 'ALERTA', 'RUPTURA']);
  });
});

describe('formatBRL', () => {
  it('escreve em real sem centavos', () => {
    const texto = formatBRL(14793885.62);
    expect(texto).toContain('R$');
    expect(texto).not.toContain(',62');
  });
});

describe('hooks', () => {
  it('usePurchasePlan chama a RPC do plano', async () => {
    untypedRpc.mockResolvedValue({ data: [{ supplier_name: 'XBZ' }], error: null });
    const q = usePurchasePlan() as unknown as QueryLike<PurchasePlanRow[]>;
    const rows = await q.queryFn();
    expect(untypedRpc).toHaveBeenCalledWith('fn_rupture_gap_purchase');
    expect(rows[0].supplierName).toBe('XBZ');
  });

  it('propaga o 42501 quando o papel nao e admin', async () => {
    untypedRpc.mockResolvedValue({ data: null, error: new Error('acesso negado') });
    const q = useRuptureConfidenceAudit() as unknown as QueryLike<unknown>;
    await expect(q.queryFn()).rejects.toThrow('acesso negado');
  });

  it('useRuptureItemsByLevel fica desligado sem nivel', () => {
    const q = useRuptureItemsByLevel(null, 0) as unknown as QueryLike<unknown>;
    expect(q.enabled).toBe(false);
  });

  it('useRuptureItemsByLevel pagina server-side pela RPC que ja existia', async () => {
    untypedRpc.mockResolvedValue({ data: [], error: null });
    const q = useRuptureItemsByLevel('CRÍTICO', 3) as unknown as QueryLike<unknown>;
    await q.queryFn();
    expect(untypedRpc).toHaveBeenCalledWith('fn_rupture_by_level', {
      p_nivel: 'CRÍTICO',
      p_limit: RUPTURE_ITEMS_PAGE_SIZE,
      p_offset: 3 * RUPTURE_ITEMS_PAGE_SIZE,
      p_preferred: true,
    });
  });
});
