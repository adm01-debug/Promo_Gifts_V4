/**
 * Catálogo da etapa Produtos da revista, paginado no servidor: a tela mostra a
 * primeira página assim que ela chega, com o total real e a ordenação aplicada
 * sobre o catálogo inteiro. A contagem por categoria lê só a coluna da
 * categoria, em paralelo, sem segurar a grade.
 */
import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useDebounce } from '@/hooks/common';
import { dbInvoke } from '@/lib/db/postgrest';
import {
  PRODUCT_SELECT_FIELDS_WITH_SALE,
  type PromobrindProduct,
} from '@/lib/external-db/product-types';
import { mapPromobrindToProduct } from '@/utils/product-mapper';
import type { Product } from '@/types/product-catalog';

export const CATALOG_PAGE_SIZE = 48;
const FACET_PAGE_SIZE = 1000;
/** Acima disso a lista de ids estoura o tamanho da URL; a tela só esconde os já adicionados. */
export const MAX_EXCLUDED_IDS = 150;

export type CatalogSort = 'name' | 'price-asc' | 'price-desc';

const ORDER_BY: Record<CatalogSort, { column: string; ascending: boolean; nullsFirst?: boolean }> =
  {
    name: { column: 'name', ascending: true },
    'price-asc': { column: 'sale_price', ascending: true, nullsFirst: false },
    'price-desc': { column: 'sale_price', ascending: false, nullsFirst: false },
  };

export interface MagazineCatalogFilters {
  search: string;
  category: string | null;
  onlyPersonalizable: boolean;
  sort: CatalogSort;
  /** Ids já adicionados à revista, para o servidor deixar de fora; `null` mostra todos. */
  excludedIds: ReadonlySet<string> | null;
}

interface CatalogPage {
  products: Product[];
  total: number | null;
  nextOffset: number | null;
}

function baseFilters(search: string): Record<string, unknown> {
  return search ? { is_active: true, _search: search } : { is_active: true };
}

async function fetchPage(
  filters: Record<string, unknown>,
  sort: CatalogSort,
  offset: number,
  signal: AbortSignal,
): Promise<CatalogPage> {
  const { records, count } = await dbInvoke<PromobrindProduct>({
    table: 'products',
    operation: 'select',
    select: PRODUCT_SELECT_FIELDS_WITH_SALE,
    filters,
    orderBy: ORDER_BY[sort],
    secondaryOrderBy: { column: 'id', ascending: true },
    limit: CATALOG_PAGE_SIZE,
    offset,
    countMode: offset === 0 ? 'exact' : 'none',
    signal,
  });
  return {
    products: records.map(mapPromobrindToProduct),
    total: offset === 0 ? count : null,
    nextOffset: records.length === CATALOG_PAGE_SIZE ? offset + records.length : null,
  };
}

async function fetchCategoryCounts(search: string, signal: AbortSignal) {
  const counts = new Map<string, number>();
  let total = 0;
  for (let offset = 0; ; offset += FACET_PAGE_SIZE) {
    const { records } = await dbInvoke<{ leaf_category_name?: string | null }>({
      table: 'products',
      operation: 'select',
      select: 'leaf_category_name',
      filters: baseFilters(search),
      orderBy: { column: 'id', ascending: true },
      limit: FACET_PAGE_SIZE,
      offset,
      countMode: 'none',
      signal,
    });
    total += records.length;
    for (const { leaf_category_name: name } of records) {
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    if (records.length < FACET_PAGE_SIZE) break;
  }
  const options = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
  return { options, total };
}

export function useMagazineCatalog({
  search,
  category,
  onlyPersonalizable,
  sort,
  excludedIds,
}: MagazineCatalogFilters) {
  const term = useDebounce(search.trim(), 300);
  const filtersKey = JSON.stringify([term, category, onlyPersonalizable, sort, !excludedIds]);
  const takeSnapshot = () => ({
    key: filtersKey,
    ids: !excludedIds || excludedIds.size > MAX_EXCLUDED_IDS ? [] : [...excludedIds].sort(),
  });
  // A lista excluída só muda junto com os filtros (ou quando um item sai da
  // revista): adicionar um produto não pode devolver a grade para a 1ª página.
  const [snapshot, setSnapshot] = useState(takeSnapshot);
  if (snapshot.key !== filtersKey || snapshot.ids.some((id) => !excludedIds?.has(id))) {
    setSnapshot(takeSnapshot());
  }

  const pages = useInfiniteQuery({
    queryKey: ['magazine-catalog', term, category, onlyPersonalizable, sort, snapshot.ids],
    queryFn: ({ pageParam, signal }) => {
      const filters = baseFilters(term);
      if (category) filters.leaf_category_name = category;
      if (onlyPersonalizable) filters.allows_personalization = true;
      if (snapshot.ids.length > 0) filters.id = { op: 'not_in', value: snapshot.ids };
      return fetchPage(filters, sort, pageParam, signal);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const facets = useQuery({
    queryKey: ['magazine-catalog-categories', term],
    queryFn: ({ signal }) => fetchCategoryCounts(term, signal),
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    products: pages.data?.pages.flatMap((page) => page.products) ?? [],
    total: pages.data?.pages[0]?.total ?? null,
    isLoading: pages.isLoading,
    isError: pages.isError,
    refetch: pages.refetch,
    hasMore: pages.hasNextPage,
    loadMore: pages.fetchNextPage,
    isLoadingMore: pages.isFetchingNextPage,
    categoryOptions: facets.data?.options ?? [],
    searchTotal: facets.data?.total ?? null,
  };
}
