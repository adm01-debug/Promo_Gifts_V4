import { describe, it, expect, vi } from 'vitest';
import { PRODUCT_DETAIL_QUERY_KEY } from '@/hooks/products/useProducts';
import { PRODUCT_DEPENDENT_QUERY_KEYS, invalidateProductCaches } from '../productCacheInvalidation';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

describe('invalidateProductCaches', () => {
  it('invalida catálogo, página do produto, kit e medidas de frete', () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);

    invalidateProductCaches({ invalidateQueries });

    const keys = invalidateQueries.mock.calls.map(([filter]) => filter.queryKey[0]);
    expect(keys).toEqual(expect.arrayContaining(['promobrind-products', 'kit-builder']));
    expect(keys).toContain('product-measures');
    expect(PRODUCT_DEPENDENT_QUERY_KEYS).toContainEqual([PRODUCT_DETAIL_QUERY_KEY]);
  });
});
