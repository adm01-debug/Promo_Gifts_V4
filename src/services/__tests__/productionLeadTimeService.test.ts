import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LEAD_TIME_BATCH_SIZE, productionLeadTimeService } from '../productionLeadTimeService';

const { inFilter } = vi.hoisted(() => ({ inFilter: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({ in: (_column: string, ids: string[]) => inFilter(table, ids) }),
    }),
  },
}));

describe('productionLeadTimeService', () => {
  beforeEach(() => {
    inFilter.mockReset();
  });

  it('junta o prazo do produto com o padrão do fornecedor', async () => {
    inFilter.mockImplementation((table: string) =>
      Promise.resolve(
        table === 'products'
          ? {
              data: [
                { id: 'p1', lead_time_days: null, supplier_id: 's1' },
                { id: 'p2', lead_time_days: 4, supplier_id: null },
              ],
              error: null,
            }
          : { data: [{ supplier_id: 's1', default_lead_time_days: 7 }], error: null },
      ),
    );

    await expect(productionLeadTimeService.listProductSuppliers(['p1', 'p2'])).resolves.toEqual([
      { productId: 'p1', leadTimeDays: null, supplierDefaultDays: 7 },
      { productId: 'p2', leadTimeDays: 4, supplierDefaultDays: null },
    ]);
  });

  it('quebra listas grandes em lotes', async () => {
    inFilter.mockResolvedValue({ data: [], error: null });
    const ids = Array.from({ length: LEAD_TIME_BATCH_SIZE + 1 }, (_, i) => `t${i}`);

    await productionLeadTimeService.listPriceBands(ids);

    expect(inFilter).toHaveBeenCalledTimes(2);
  });

  it('erro de leitura vira exceção, não lista vazia', async () => {
    inFilter.mockResolvedValue({ data: null, error: { message: 'x' } });

    await expect(productionLeadTimeService.listPriceBands(['t1'])).rejects.toThrow(
      'faixas da tabela de preço de gravação',
    );
  });
});
