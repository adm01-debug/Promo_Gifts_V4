/**
 * Regras da `product-webhook` que não dependem de rede nem de banco: fornecedor,
 * destaque, SKU repetido no lote e agrupamento por colunas.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const normalizeKey = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, " ");

export interface SupplierRow {
  id: string;
  name: string | null;
  code: string | null;
}

export interface SupplierMaps {
  ids: ReadonlySet<string>;
  /** `null` = a mesma chave aponta para dois fornecedores: ambíguo, não resolve. */
  byCode: ReadonlyMap<string, string | null>;
  byName: ReadonlyMap<string, string | null>;
}

export function buildSupplierMaps(rows: readonly SupplierRow[]): SupplierMaps {
  const byCode = new Map<string, string | null>();
  const byName = new Map<string, string | null>();
  const put = (map: Map<string, string | null>, key: string | null, id: string) => {
    if (!key?.trim()) return;
    const k = normalizeKey(key);
    const previous = map.get(k);
    map.set(k, previous === undefined || previous === id ? id : null);
  };
  for (const row of rows) {
    put(byCode, row.code, row.id);
    put(byName, row.name, row.id);
  }
  return { ids: new Set(rows.map((row) => row.id)), byCode, byName };
}

/** Aceita UUID que exista, código ou nome do fornecedor. Código ambíguo não cai no nome. */
export function resolveSupplierId(
  raw: { supplier_id?: number | string | null; supplier_name?: string | null },
  maps: SupplierMaps,
): string | null {
  if (typeof raw.supplier_id === "string" && UUID_RE.test(raw.supplier_id)) {
    const id = raw.supplier_id.toLowerCase();
    return maps.ids.has(id) ? id : null;
  }
  for (const candidate of [raw.supplier_id, raw.supplier_name]) {
    if (candidate === null || candidate === undefined || candidate === "") continue;
    const key = normalizeKey(String(candidate));
    const hit = maps.byCode.has(key) ? maps.byCode.get(key) : maps.byName.get(key);
    if (hit) return hit;
  }
  return null;
}

export interface FeaturedColumns {
  is_featured?: boolean;
  is_featured_expires_at?: string | null;
}

/**
 * Destaque: sem decisão no payload, nenhuma coluna vai (o destaque atual sobrevive a um sync
 * de preço). Ligar exige a data de fim, que o banco cobra
 * (`chk_products_featured_requires_expires`).
 */
export function featuredColumns(
  product: { featured?: boolean; featured_expires_at?: string | null },
): FeaturedColumns {
  if (product.featured_expires_at !== undefined) {
    const expires = product.featured_expires_at;
    return {
      is_featured: product.featured === true && expires !== null,
      is_featured_expires_at: expires,
    };
  }
  if (product.featured === false) return { is_featured: false, is_featured_expires_at: null };
  return {};
}

/**
 * SKU repetido no mesmo lote faz o Postgres recusar o lote inteiro (21000). Fica a última
 * ocorrência que dá para gravar; se nenhuma der, a última.
 */
export function dedupeBySku<T extends { sku: string }>(
  items: readonly T[],
  isWritable: (item: T, index: number) => boolean,
): { indexes: number[]; discarded: number } {
  const last = new Map<string, number>();
  const lastWritable = new Map<string, number>();
  items.forEach((item, index) => {
    last.set(item.sku, index);
    if (isWritable(item, index)) lastWritable.set(item.sku, index);
  });
  const indexes = [...last]
    .map(([sku, index]) => lastWritable.get(sku) ?? index)
    .sort((a, b) => a - b);
  return { indexes, discarded: items.length - indexes.length };
}

/**
 * O upsert em lote grava NULL na coluna que falta em uma linha e existe em outra. Linhas com
 * as mesmas colunas vão juntas; assim "não informado" preserva o que está no banco.
 */
export function groupByColumns<T extends object>(rows: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = Object.entries(row)
      .filter(([, value]) => value !== undefined)
      .map(([column]) => column)
      .sort()
      .join(",");
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.values()];
}

/** Erro do PostgREST é objeto simples: `instanceof Error` escondia o motivo como "Unknown error". */
export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Unknown error";
}
