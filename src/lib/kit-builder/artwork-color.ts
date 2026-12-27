/** Cor da arte informada pelo vendedor: hexadecimal ou código Pantone. */

export const ARTWORK_COLOR_PRESETS = [
  '#ffffff',
  '#111827',
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#f59e0b',
] as const;

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const PANTONE_PREFIX = /^(?:pantone|pms)\s*/i;
const PANTONE_CODE = /^(\d{3,4}(?:\s*[a-z]{1,3})?|[a-z][a-z ]{2,20}(?:\s+[a-z]{1,3})?)$/i;
const BARE_PANTONE_CODE = /^\d{3,4}\s*(?:c|u|m|cp|up)$/i;

export function isHexColor(value: string): boolean {
  return value.startsWith('#') && HEX.test(value);
}

/** `#abc`, `AABBCC`, `pantone 286 c`, `286C` → forma única; texto ilegível → null. */
export function normalizeArtworkColor(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (!value) return null;
  const hasPrefix = PANTONE_PREFIX.test(value);
  const code = value.replace(PANTONE_PREFIX, '').trim();
  if ((hasPrefix && PANTONE_CODE.test(code)) || (!hasPrefix && BARE_PANTONE_CODE.test(value))) {
    return `Pantone ${code
      .toUpperCase()
      .replace(/^(\d+)\s*/, '$1 ')
      .trim()}`;
  }
  const hex = HEX.exec(value)?.[1]?.toLowerCase();
  if (!hex) return null;
  return `#${hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex}`;
}
