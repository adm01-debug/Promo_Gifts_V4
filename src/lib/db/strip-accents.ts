/** Strip accents via NFD decomposition (mirrors normalizeProductSearch no cliente). */
export function stripAccents(s: string): string {
  // Strip combining diacritical marks (U+0300-U+036F) — mirrors normalizeProductSearch.
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}
