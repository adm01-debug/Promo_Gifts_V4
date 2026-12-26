/**
 * Resolução da categoria de um produto vindo de webhook externo, sem depender
 * de `categories.bitrix_id`.
 *
 * Ordem de confiança:
 *   1. nome/alias informado no payload (`category_name`, depois `subcategory`) —
 *      casa primeiro no mapa de aliases e depois no mapa de nomes;
 *   2. `category_id` numérico (formato legado do Bitrix), como último recurso.
 *
 * A função é pura para poder ser testada sem banco.
 */
export type ResolveCategoryRaw = {
  category_id?: number | string | null;
  category_name?: string | null;
  subcategory?: string | null;
};

export type ResolveCategoryMaps = {
  byAlias: ReadonlyMap<string, string>;
  byName: ReadonlyMap<string, string>;
  byLegacyId: ReadonlyMap<number, string>;
};

export function resolveCategoryId(
  raw: ResolveCategoryRaw,
  maps: ResolveCategoryMaps,
): string | null {
  for (const candidate of [raw.category_name, raw.subcategory]) {
    if (typeof candidate !== 'string') continue;
    const key = candidate.trim();
    if (!key) continue;
    const byAlias = maps.byAlias.get(key);
    if (byAlias) return byAlias;
    const byName = maps.byName.get(key);
    if (byName) return byName;
  }
  if (typeof raw.category_id === 'number') {
    return maps.byLegacyId.get(raw.category_id) ?? null;
  }
  return null;
}

/** Nomes de categoria presentes no payload, para a consulta de aliases. */
export function collectCategoryNames(chunk: readonly ResolveCategoryRaw[]): string[] {
  const names = new Set<string>();
  for (const raw of chunk) {
    for (const candidate of [raw.category_name, raw.subcategory]) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        names.add(candidate.trim());
      }
    }
  }
  return [...names];
}
