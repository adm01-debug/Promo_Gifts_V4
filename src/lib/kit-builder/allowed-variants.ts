/**
 * Variantes permitidas por produto de catálogo.
 *
 * A restrição vive em `product_kit_components.allowed_variant_ids` (jsonb):
 * cada componente de uma composição nativa lista as variações (ids de produto)
 * que podem ocupar aquela posição. O Kit Builder lia a coluna homônima em
 * `products`, que não existe — `allowedVariantIds` ficava sempre `undefined` e o
 * `VariantSelector` (troca de item substituível) nunca aparecia.
 *
 * Como o mesmo produto pode estar em várias composições, a regra aplicada é a
 * união das listas: se qualquer composição permite a variação, ela é oferecida.
 */
import { dbInvoke } from '@/lib/db/postgrest';
import { logger } from '@/lib/logger';

export const COMPONENT_PAGE_SIZE = 500;

export type AllowedVariantsByProduct = Record<string, string[]>;

interface ComponentVariantRow {
  component_product_id?: string | null;
  allowed_variant_ids?: unknown;
}

/** Une as listas de variantes por componente, ignorando lixo e duplicatas. */
export function mergeAllowedVariants(rows: readonly ComponentVariantRow[]): AllowedVariantsByProduct {
  const map: AllowedVariantsByProduct = {};
  for (const row of rows) {
    const productId = row.component_product_id;
    if (typeof productId !== 'string' || productId.length === 0) continue;
    const raw = row.allowed_variant_ids;
    if (!Array.isArray(raw)) continue;
    for (const value of raw) {
      if (typeof value !== 'string' || value.length === 0) continue;
      if (!map[productId]) map[productId] = [];
      const list = map[productId];
      if (!list.includes(value)) list.push(value);
    }
  }
  return map;
}

async function fetchPage(offset: number) {
  return dbInvoke<ComponentVariantRow>({
    table: 'product_kit_components',
    operation: 'select',
    filters: {},
    select: 'component_product_id, allowed_variant_ids',
    limit: COMPONENT_PAGE_SIZE,
    offset,
    orderBy: { column: 'id', ascending: true },
    countMode: offset === 0 ? 'exact' : 'none',
  });
}

let cache: { at: number; value: AllowedVariantsByProduct } | null = null;
const CACHE_MS = 5 * 60 * 1000;

/** Lê a tabela inteira (paginada) e devolve o mapa produto → variantes. */
export async function fetchAllowedVariantsByProduct(): Promise<AllowedVariantsByProduct> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  try {
    const first = await fetchPage(0);
    const rows: ComponentVariantRow[] = [...(first.records ?? [])];
    const total = first.count;
    if (rows.length >= COMPONENT_PAGE_SIZE && typeof total === 'number') {
      for (let offset = COMPONENT_PAGE_SIZE; offset < total; offset += COMPONENT_PAGE_SIZE) {
        const page = await fetchPage(offset);
        rows.push(...(page.records ?? []));
      }
    }
    const value = mergeAllowedVariants(rows);
    cache = { at: Date.now(), value };
    return value;
  } catch (err) {
    // Sem a restrição o kit continua utilizável: nunca bloquear o editor por isso.
    logger.warn('[kit-builder] variantes permitidas indisponíveis', err);
    return {};
  }
}

/** Aplica a restrição ao item já convertido, sem duplicar ids. */
export function withAllowedVariants<T extends { id: string; allowedVariantIds?: string[] }>(
  item: T,
  allowed: readonly string[] | undefined,
): T {
  if (!allowed || allowed.length === 0) return item;
  const ids = [...new Set(allowed)].filter((id) => id !== item.id);
  if (ids.length === 0) return item;
  return { ...item, allowedVariantIds: ids };
}
