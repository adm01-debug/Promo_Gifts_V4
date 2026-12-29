/**
 * Kit Builder Queries Hook
 * Isolates React Query calls to prevent "Should have a queue" React bug
 * caused by too many hooks in a single component/hook.
 */

import { dbInvoke } from '@/lib/db/postgrest';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  type KitBox,
  type KitItem,
  type BoxFilters,
  type ItemFilters,
  type ExternalProductForKit,
} from '@/lib/kit-builder';

// Import transformers from the main hook file
import {
  transformToKitBox,
  transformToKitItem,
} from '@/hooks/kit-builder/useKitBuilderTransformers';
import { fetchKitStockVariants, evaluateKitStock } from '@/hooks/kit-builder/useKitStockValidation';
import { logger } from '@/lib/logger';
import { fetchAllowedVariantsByProduct, withAllowedVariants } from '@/lib/kit-builder/allowed-variants';

const PRODUCT_PAGE_SIZE = 200;
const PAGE_CONCURRENCY = 6;

// Keep public-view projections as constants so contract tests can protect this
// module from PostgREST 42703 regressions. The Gold view intentionally exposes
// `sale_price`, not the private/legacy `base_price` field.
export const KIT_PACKAGING_SELECT =
  'id, name, sku, sale_price, primary_image_url, images, dimensions, weight_g, materials, internal_width_cm, internal_height_cm, internal_length_cm, packing_type, packing_classification, packaging_finish, product_type, box_weight_kg, stock_quantity';

// `category_name` não existe em `v_products_public` — só a tabela-base
// `products` tem essa coluna (auditoria de 2026-09-24, PostgREST 42703 em
// produção desde a PR #1859/commit 8929214, com o catálogo de itens do Kit
// Builder ficando vazio pra todo usuário). A view expõe `leaf_category_name`;
// o alias `category_name:leaf_category_name` mantém a chave que
// useKitBuilderTransformers.ts já lê, sem tocar no transformer/tipo.
export const KIT_ITEM_SELECT =
  'id, name, sku, sale_price, primary_image_url, images, dimensions, category_id, category_name:leaf_category_name, weight_g, materials, width_cm, height_cm, length_cm, capacity_ml, colors, packing_classification, packing_type, product_type, allows_personalization, tags';

export function isCanonicalPackagingProduct(product: ExternalProductForKit): boolean {
  return product.product_type === 'packaging';
}

export function isKitSelectableProduct(product: ExternalProductForKit): boolean {
  // `packing_type` describes a product's shipping/package metadata in the
  // catalog. It is not an authoritative product role: excluding every row
  // whose text contains "caixa" or "embalagem" hides valid kit components.
  return !isCanonicalPackagingProduct(product);
}

/**
 * Reads the complete result set in deterministic pages. The former fixed
 * `limit: 200` silently hid eligible products/boxes once the catalog grew;
 * that is especially harmful when a composition needs a less common package.
 */
export async function fetchAllActiveProducts(
  select: string,
  search: string,
  fixedFilters: Record<string, unknown> = {},
): Promise<ExternalProductForKit[]> {
  const filters: Record<string, unknown> = { active: true, ...fixedFilters };
  if (search) filters._search = search;

  const fetchPage = (offset: number) =>
    dbInvoke<ExternalProductForKit>({
      table: 'products',
      operation: 'select',
      filters,
      select,
      limit: PRODUCT_PAGE_SIZE,
      offset,
      orderBy: { column: 'name', ascending: true },
      secondaryOrderBy: { column: 'id', ascending: true },
      // One exact count lets us stop without relying on a short final page.
      countMode: offset === 0 ? 'exact' : 'none',
    });

  const first = await fetchPage(0);
  const records: ExternalProductForKit[] = [...(first.records ?? [])];
  if (records.length === 0 || records.length < PRODUCT_PAGE_SIZE) return records;

  const total = first.count;
  if (total !== null && total !== undefined) {
    // Com o total conhecido, as páginas restantes saem em paralelo (lotes de
    // PAGE_CONCURRENCY). Em série, o catálogo de ~8 mil itens levava ~19 s
    // (40 páginas × ~470 ms) até o Kit Builder mostrar o primeiro item.
    const offsets: number[] = [];
    for (let offset = PRODUCT_PAGE_SIZE; offset < total; offset += PRODUCT_PAGE_SIZE) {
      offsets.push(offset);
    }
    for (let i = 0; i < offsets.length; i += PAGE_CONCURRENCY) {
      const pages = await Promise.all(offsets.slice(i, i + PAGE_CONCURRENCY).map(fetchPage));
      for (const page of pages) records.push(...(page.records ?? []));
    }
    return records;
  }

  // Sem total (count indisponível): segue em série até a página curta.
  let offset = records.length;
  while (true) {
    const result = await fetchPage(offset);
    records.push(...(result.records ?? []));
    if (result.records.length === 0 || result.records.length < PRODUCT_PAGE_SIZE) {
      return records;
    }
    offset += result.records.length;
  }
}

export function filterBoxes(
  boxes: KitBox[],
  search: string | null,
  dimFilters?: Omit<BoxFilters, 'search'>,
): KitBox[] {
  let filtered = boxes;
  const hasInvalidRange = (min?: number, max?: number) =>
    min !== undefined && max !== undefined && min > max;
  const invalidWidthRange = hasInvalidRange(dimFilters?.minWidth, dimFilters?.maxWidth);
  const invalidHeightRange = hasInvalidRange(dimFilters?.minHeight, dimFilters?.maxHeight);
  const invalidDepthRange = hasInvalidRange(dimFilters?.minDepth, dimFilters?.maxDepth);
  const invalidPriceRange = hasInvalidRange(dimFilters?.minPrice, dimFilters?.maxPrice);
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        (b.materials ?? (b.material ? [b.material] : [])).some((m) => m.toLowerCase().includes(q)),
    );
  }
  if (dimFilters?.minWidth && !invalidWidthRange) {
    const minWidth = dimFilters.minWidth;
    filtered = filtered.filter((b) => b.internalWidth >= minWidth);
  }
  if (dimFilters?.maxWidth && !invalidWidthRange) {
    filtered = filtered.filter((b) => b.internalWidth <= dimFilters.maxWidth!);
  }
  if (dimFilters?.minHeight && !invalidHeightRange) {
    const minHeight = dimFilters.minHeight;
    filtered = filtered.filter((b) => b.internalHeight >= minHeight);
  }
  if (dimFilters?.maxHeight && !invalidHeightRange) {
    filtered = filtered.filter((b) => b.internalHeight <= dimFilters.maxHeight!);
  }
  if (dimFilters?.minDepth && !invalidDepthRange) {
    const minDepth = dimFilters.minDepth;
    filtered = filtered.filter((b) => b.internalDepth >= minDepth);
  }
  if (dimFilters?.maxDepth && !invalidDepthRange) {
    filtered = filtered.filter((b) => b.internalDepth <= dimFilters.maxDepth!);
  }
  if (dimFilters?.minPrice && !invalidPriceRange) {
    filtered = filtered.filter((b) => b.price >= dimFilters.minPrice!);
  }
  if (dimFilters?.maxPrice && !invalidPriceRange) {
    filtered = filtered.filter((b) => b.price <= dimFilters.maxPrice!);
  }
  // Material is intentionally NOT applied here: BoxSelector needs the
  // material-agnostic set (respecting every other filter) to compute an
  // honest per-material count for its multi-select checkboxes, then applies
  // the selected materials itself before rendering/ranking.
  if (dimFilters?.boxType) filtered = filtered.filter((b) => b.boxType === dimFilters.boxType);
  if (dimFilters?.finish) filtered = filtered.filter((b) => b.finish === dimFilters.finish);
  return filtered;
}

export function normalizeKitSearchTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR');
}

export function filterItems(items: KitItem[], search: string): KitItem[] {
  if (!search) return items;
  const q = normalizeKitSearchTerm(search);
  return items.filter((item) =>
    [item.name, item.sku, item.category, item.material, ...(item.tags ?? [])]
      .filter((value): value is string => typeof value === 'string')
      .some((value) => normalizeKitSearchTerm(value).includes(q)),
  );
}

/**
 * A count is not an identity. React Query must invalidate the stock aggregate
 * when a refreshed catalog swaps IDs while retaining the same total number of
 * rows. Joining sorted canonical IDs is exact (rather than a collision-prone
 * hash) and only lives in the in-memory query key.
 */
export function buildKitCatalogStockKey(productIds: readonly string[]): string {
  return productIds.join(',');
}

export interface KitComponentPrintArea {
  code: string;
  name: string;
}

/**
 * `product_kit_components`/`kit_component_print_areas` é escopada aos
 * templates de kit curados: 0% de cobertura no catálogo ativo (ver
 * docs/audits/KIT_MAKER_PRINT_AREAS_2026-09.md). A fonte com cobertura real
 * por produto é `print_area_techniques` (mesma usada em
 * `hooks/simulation/usePrintAreas.ts`), direto por `product_id`.
 */
async function fetchKitComponentPrintAreas(productId: string): Promise<KitComponentPrintArea[]> {
  const areasResult = await dbInvoke<{
    location_code: string | null;
    location_name: string | null;
    technique_order: number | null;
  }>({
    table: 'print_area_techniques',
    operation: 'select',
    filters: { product_id: productId, is_active: true },
    select: 'location_code, location_name, technique_order',
    orderBy: { column: 'technique_order', ascending: true },
  });

  const seen = new Set<string>();
  const areas: KitComponentPrintArea[] = [];
  for (const row of areasResult.records ?? []) {
    if (!row.location_code || !row.location_name || seen.has(row.location_code)) continue;
    seen.add(row.location_code);
    areas.push({ code: row.location_code, name: row.location_name });
  }
  return areas;
}

/**
 * Áreas de gravação reais de um produto do kit. Consulta pontual por
 * produto — só habilita quando `productId` é conhecido, nunca pré-carrega
 * para o kit inteiro (evita N queries por card renderizado).
 */
export function useKitComponentPrintAreas(productId: string | null) {
  return useQuery({
    queryKey: ['kit-builder', 'kit-component-print-areas', productId],
    queryFn: () => fetchKitComponentPrintAreas(productId!),
    enabled: !!productId,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useKitBuilderQueries() {
  // Debounced search state
  const [boxSearchInput, setBoxSearchInput] = useState('');
  const [itemSearchInput, setItemSearchInput] = useState('');
  const [debouncedBoxSearch, setDebouncedBoxSearch] = useState('');
  const [debouncedItemSearch, setDebouncedItemSearch] = useState('');
  const [boxDimFilters, setBoxDimFilters] = useState<Omit<BoxFilters, 'search'>>({});
  const [itemExtraFilters, setItemExtraFilters] = useState<Omit<ItemFilters, 'search'>>({});

  // Debounce with cleanup
  const boxTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const itemTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (boxTimerRef.current) clearTimeout(boxTimerRef.current);
    boxTimerRef.current = setTimeout(() => setDebouncedBoxSearch(boxSearchInput), 300);
    return () => {
      if (boxTimerRef.current) clearTimeout(boxTimerRef.current);
    };
  }, [boxSearchInput]);

  useEffect(() => {
    if (itemTimerRef.current) clearTimeout(itemTimerRef.current);
    itemTimerRef.current = setTimeout(() => setDebouncedItemSearch(itemSearchInput), 300);
    return () => {
      if (itemTimerRef.current) clearTimeout(itemTimerRef.current);
    };
  }, [itemSearchInput]);

  const setBoxFilters = useCallback((filters: BoxFilters) => {
    setBoxSearchInput(filters.search || '');
    const { search: _boxSearch, ...rest } = filters;
    setBoxDimFilters(rest);
  }, []);

  const setItemFilters = useCallback((filters: ItemFilters) => {
    setItemSearchInput(filters.search || '');
    const { search: _itemSearch, ...rest } = filters;
    setItemExtraFilters(rest);
  }, []);

  // Query: boxes come from the canonical Gold packaging rows.  A previous
  // heuristic searched arbitrary products with "caixa" in packing_type; those
  // rows describe their shipping package and almost never have usable internal
  // dimensions, so the transformer correctly discarded every candidate.
  const {
    data: completeBoxCatalog = [],
    isLoading: isLoadingBoxes,
    error: boxQueryError,
    refetch: refetchBoxes,
  } = useQuery({
    queryKey: ['kit-builder', 'boxes', 'complete-catalog'],
    queryFn: async () => {
      try {
        const products = await fetchAllActiveProducts(KIT_PACKAGING_SELECT, '', {
          product_type: 'packaging',
        });
        return products
          .filter(isCanonicalPackagingProduct)
          .map((p) => transformToKitBox(p))
          .filter((box): box is KitBox => box !== null);
      } catch (err) {
        logger.warn('[KitBuilder] External DB unavailable for boxes', err);
        throw err;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  // Query: items
  const {
    data: rawItemCatalog = [],
    isLoading: isLoadingItems,
    error: itemQueryError,
    refetch: refetchItems,
  } = useQuery({
    queryKey: ['kit-builder', 'items', 'complete-catalog'],
    queryFn: async () => {
      try {
        const products = await fetchAllActiveProducts(KIT_ITEM_SELECT, '');
        const allowedVariants = await fetchAllowedVariantsByProduct();
        return products
          .filter(isKitSelectableProduct)
          .map((p) => transformToKitItem(p))
          .filter((item): item is KitItem => item !== null)
          .map((item) => withAllowedVariants(item, allowedVariants[item.id]));
      } catch (err) {
        logger.warn('[KitBuilder] External DB unavailable for items', err);
        throw err;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  // Query: estoque agregado de todo o catálogo de itens, numa única leitura
  // paginada (mesma fonte de `useKitStockValidation`) — nunca uma consulta
  // por card. A chave contém a identidade completa, não só o comprimento:
  // catálogos diferentes com o mesmo total não podem compartilhar estoque.
  const itemProductIds = useMemo(() => rawItemCatalog.map((item) => item.id), [rawItemCatalog]);
  const itemCatalogStockKey = useMemo(
    () => buildKitCatalogStockKey(itemProductIds),
    [itemProductIds],
  );
  const { data: itemStockData, isError: itemStockErrored } = useQuery({
    queryKey: ['kit-builder', 'items', 'stock', itemCatalogStockKey],
    queryFn: () => fetchKitStockVariants(itemProductIds),
    enabled: itemProductIds.length > 0,
    staleTime: 60 * 1000,
    retry: 1,
  });

  // `null` (desconhecido) e `0` (sem estoque) nunca podem ser confundidos —
  // mesma semântica já validada em `evaluateKitStock`/`useKitStockValidation`.
  // Quando as retries se esgotam, a query erra e `itemStockData` nunca chega
  // a existir; sem tratar isso à parte, `stock` ficaria `undefined` (lido
  // pelo StockBadge como "carregando") para sempre, mesmo sem requisição em
  // andamento — precisa virar `null` (desconhecido) assim que a busca falhar.
  const completeItemCatalog = useMemo(() => {
    if (itemStockErrored) {
      return rawItemCatalog.map((item) => ({ ...item, stock: null }));
    }
    if (!itemStockData) return rawItemCatalog;
    const { stockByProduct, unknownProductIds } = evaluateKitStock(
      itemStockData,
      rawItemCatalog,
      null,
      1,
    );
    return rawItemCatalog.map((item) => ({
      ...item,
      stock: unknownProductIds.has(item.id) ? null : (stockByProduct.get(item.id) ?? 0),
    }));
  }, [rawItemCatalog, itemStockData, itemStockErrored]);

  // Selector filters are projections over the complete cached catalogs. The
  // AI resolver receives the unfiltered arrays below, so a previous human
  // search can never constrain a new briefing or yield a false empty result.
  const availableBoxes = useMemo(
    () => filterBoxes(completeBoxCatalog, debouncedBoxSearch, boxDimFilters),
    [boxDimFilters, completeBoxCatalog, debouncedBoxSearch],
  );
  const availableItems = useMemo(
    () => filterItems(completeItemCatalog, debouncedItemSearch),
    [completeItemCatalog, debouncedItemSearch],
  );

  return {
    availableBoxes,
    availableItems,
    completeBoxCatalog,
    completeItemCatalog,
    isLoadingBoxes,
    isLoadingItems,
    boxError: boxQueryError instanceof Error ? boxQueryError.message : null,
    itemError: itemQueryError instanceof Error ? itemQueryError.message : null,
    refetchBoxes,
    refetchItems,
    boxFilters: { search: boxSearchInput, ...boxDimFilters } as BoxFilters,
    itemFilters: { search: itemSearchInput, ...itemExtraFilters } as ItemFilters,
    setBoxFilters,
    setItemFilters,
  };
}
