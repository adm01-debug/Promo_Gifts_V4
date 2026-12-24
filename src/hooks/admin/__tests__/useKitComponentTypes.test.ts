import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchKitComponentTypes, kitCategoryLabel } from '@/hooks/admin/useKitComponentTypes';

const h = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as unknown },
  order: vi.fn(),
  eq: vi.fn(),
  select: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const chain = {
    select: h.select,
    eq: h.eq,
    order: h.order,
  };
  return { supabase: { from: () => chain } };
});

describe('useKitComponentTypes', () => {
  beforeEach(() => {
    h.select.mockReset().mockImplementation(() => ({ eq: h.eq }));
    h.eq.mockReset().mockImplementation(() => ({ order: h.order }));
    let calls = 0;
    h.order.mockReset().mockImplementation(() => {
      calls += 1;
      return calls < 3 ? { order: h.order } : Promise.resolve(h.result);
    });
  });

  it('le so os tipos ativos e mapeia as colunas', async () => {
    h.result = {
      data: [
        {
          code: 'TABUA',
          name: 'Tábua',
          category: 'utensilio',
          typical_length_mm: 300,
          typical_width_mm: 200,
          typical_height_mm: 15,
          typical_weight_g: 400,
          is_personalizable_by_default: true,
        },
      ],
      error: null,
    };
    await expect(fetchKitComponentTypes()).resolves.toEqual([
      {
        code: 'TABUA',
        name: 'Tábua',
        category: 'utensilio',
        typicalLengthMm: 300,
        typicalWidthMm: 200,
        typicalHeightMm: 15,
        typicalWeightG: 400,
        isPersonalizableByDefault: true,
      },
    ]);
    expect(h.eq).toHaveBeenCalledWith('is_active', true);
  });

  it('propaga o erro da query', async () => {
    h.result = { data: null, error: new Error('rls') };
    await expect(fetchKitComponentTypes()).rejects.toThrow('rls');
  });

  it('traduz a categoria para o rotulo', () => {
    expect(kitCategoryLabel('utensilio')).toBe('Utensílios');
    expect(kitCategoryLabel(null)).toBe('Outros');
    expect(kitCategoryLabel('nova')).toBe('nova');
  });
});
