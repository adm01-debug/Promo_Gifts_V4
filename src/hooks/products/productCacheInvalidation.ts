/**
 * Invalidação de cache das telas que mostram produto. Cada uma lê o mesmo cadastro
 * com a própria chave: sem isto, a edição só aparecia quando o cache vencesse.
 */
import type { QueryClient } from '@tanstack/react-query';
import { FREIGHT_QUERY_KEYS } from '@/hooks/freight/keys';

/** `promobrind-product` é o `PRODUCT_DETAIL_QUERY_KEY`; o teste garante que continuam iguais. */
export const PRODUCT_DEPENDENT_QUERY_KEYS: ReadonlyArray<readonly unknown[]> = [
  ['promobrind-products'],
  ['promobrind-products-catalog'],
  ['promobrind-products-lightweight'],
  ['promobrind-product'],
  ['related-products'],
  ['kit-builder'],
  FREIGHT_QUERY_KEYS.productMeasuresAll,
];

type QueryInvalidator = Pick<QueryClient, 'invalidateQueries'>;

export function invalidateProductCaches(queryClient: QueryInvalidator): void {
  for (const queryKey of PRODUCT_DEPENDENT_QUERY_KEYS) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
