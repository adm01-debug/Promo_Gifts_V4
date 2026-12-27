/**
 * Cores do confete derivadas dos tokens do tema. O canvas-confetti só entende
 * hexadecimal: o valor HSL do token é convertido aqui.
 */
const CONFETTI_TOKEN_VARS = ['--brand-primary', '--brand-primary-glow', '--success'] as const;

/** Converte o valor HSL de um token ("217 91% 60%") em hexadecimal; `null` se inválido. */
function tokenValueToHex(rawValue: string): string | null {
  const [hue, saturation, lightness, ...extra] = rawValue.trim().split(/\s+/).map(parseFloat);
  if (hue === undefined || saturation === undefined || lightness === undefined) return null;
  if (extra.length > 0 || [hue, saturation, lightness].some(Number.isNaN)) return null;
  const l = lightness / 100;
  const chroma = (saturation / 100) * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = l - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export function getConfettiTokenColors(): string[] {
  if (typeof window === 'undefined' || typeof document === 'undefined') return [];
  const styles = getComputedStyle(document.documentElement);
  return CONFETTI_TOKEN_VARS.map((name) => tokenValueToHex(styles.getPropertyValue(name))).filter(
    (color): color is string => color !== null,
  );
}
