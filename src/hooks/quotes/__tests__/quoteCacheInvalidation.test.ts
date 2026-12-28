import { describe, expect, it } from 'vitest';
import {
  QUOTE_DEPENDENT_QUERY_KEYS,
  invalidateQuoteCaches,
} from '@/hooks/quotes/quoteCacheInvalidation';
import { SELLER_DISCOUNT_LIMITS_KEY } from '@/hooks/quotes/useSellerDiscountLimits';

const createRecorder = () => {
  const keys: Array<readonly unknown[]> = [];
  return {
    keys,
    client: {
      invalidateQueries: (filters: { queryKey?: readonly unknown[] }) => {
        if (filters.queryKey) keys.push(filters.queryKey);
        return Promise.resolve();
      },
    },
  };
};

describe('invalidateQuoteCaches', () => {
  it('invalida a contagem de itens, os widgets e o limite de desconto junto com a lista', () => {
    const { client, keys } = createRecorder();

    invalidateQuoteCaches(client);

    expect(keys).toEqual([
      ['quotes'],
      ['quote-item-counts'],
      ['my-discount-requests-widget'],
      ['seller-discount-limits'],
      ['client-quotes'],
      ['my-recent-quotes-widget'],
      ['dashboard-sales-kpis'],
      ['sales-goal-quotes'],
    ]);
  });

  it('mantém as chaves iguais às dos módulos donos', () => {
    expect(QUOTE_DEPENDENT_QUERY_KEYS).toContainEqual([SELLER_DISCOUNT_LIMITS_KEY]);
  });
});
