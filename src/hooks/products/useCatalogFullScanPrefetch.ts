/**
 * useCatalogFullScanPrefetch — decide quando o catálogo precisa baixar TODAS as
 * páginas e, só nesse caso, agenda o prefetch página a página.
 *
 * Antes (bloco 4.1 do plano Medallion): `useCatalogState` chamava
 * `fetchNextPage()` sempre que havia próxima página, então abrir o catálogo sem
 * filtro nenhum percorria as ~8.500 linhas em páginas de 500. Sem filtro, a
 * ordem do servidor já é a ordem da tela e a próxima página só é buscada quando
 * o usuário rola até o fim (`loadMore` em `useCatalogState`).
 *
 * O prefetch total continua SÓ enquanto o resultado depende de cruzamento no
 * cliente — sem ele, um produto filtrado que mora numa página ainda não baixada
 * sumiria da grade:
 *   - filtros que geram listas de IDs (cor, categoria, material, metadados,
 *     tamanho, técnica) ou que filtram campos do produto (preço, estoque, kit…);
 *   - busca (o re-rank fuzzy roda sobre o que já foi baixado);
 *   - ordenações em que o comparador do cliente não bate com o ORDER BY do
 *     servidor (preço usa `sale_price` no banco e `sale_price ?? cost_price` na
 *     tela; nome depende de collation; best-seller tem fallback client-side;
 *     color-match não existe no servidor).
 */
import { useEffect, useRef } from 'react';

/** Ordenações em que o ORDER BY do servidor (com desempate por id) é a ordem final da tela. */
const SERVER_ORDERED_SORTS: ReadonlySet<string> = new Set(['newest']);

export interface CatalogFullScanInput {
  /** Algum filtro que só é aplicado no cliente está ativo. */
  hasClientSideFilter: boolean;
  /** Termo de busca efetivamente enviado ao servidor (debounced). */
  search: string;
  sortBy: string;
}

/** true quando a grade só fica correta com todas as páginas do catálogo em memória. */
export function catalogNeedsFullScan({
  hasClientSideFilter,
  search,
  sortBy,
}: CatalogFullScanInput): boolean {
  if (hasClientSideFilter) return true;
  if (search.trim() !== '') return true;
  return !SERVER_ORDERED_SORTS.has(sortBy);
}

interface FullScanPrefetchOptions {
  enabled: boolean;
  hasNextPage: boolean | undefined;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
}

/** Busca a próxima página em idle enquanto `enabled` e houver página — até esgotar o catálogo. */
export function useCatalogFullScanPrefetch({
  enabled,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: FullScanPrefetchOptions): void {
  // BUG-CS-03 FIX: Guard against multiple simultaneous prefetch calls.
  // Original enqueued a new requestIdleCallback every time hasNextPage changed,
  // causing duplicated fetchNextPage calls.
  const prefetchScheduledRef = useRef(false);

  useEffect(() => {
    if (enabled && hasNextPage && !isFetchingNextPage && !prefetchScheduledRef.current) {
      prefetchScheduledRef.current = true;
      if ('requestIdleCallback' in window) {
        // BUG-CS-04 FIX (2026-06-21): capturar handle para cancelar no cleanup.
        // Sem isto, se o componente desmontar enquanto o callback está pendente,
        // fetchNextPage() é chamado após desmontagem. React-query tolera, mas
        // cancelar é mais correto e evita trabalho desnecessário.
        const idleHandle = window.requestIdleCallback(() => {
          void fetchNextPage().finally(() => {
            prefetchScheduledRef.current = false;
          });
        });
        return () => {
          window.cancelIdleCallback(idleHandle);
          prefetchScheduledRef.current = false;
        };
      }
      const prefetchTimer = setTimeout(() => {
        void fetchNextPage().finally(() => {
          prefetchScheduledRef.current = false;
        });
      }, 1000);
      return () => {
        clearTimeout(prefetchTimer);
        prefetchScheduledRef.current = false;
      };
    }
  }, [enabled, hasNextPage, isFetchingNextPage, fetchNextPage]);
}
