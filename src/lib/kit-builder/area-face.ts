/**
 * Face (frente/verso) da área de gravação cadastrada.
 *
 * O catálogo não tem coluna própria de face: a informação está no código da
 * área (`LADO-B`, `VERSO`, `COSTAS`…) e no nome ("Lado B - Verso"). Derivar
 * daqui evita que duas áreas da mesma face apareçam como "Frente" e "Verso" na
 * prévia e o vendedor configure a gravação do lado errado.
 */
const BACK_FACE_PATTERN = /\b(VERSO|COSTAS|TRASEIRA|TRAS|BACK)\b|\b(LADO|LAMINA)[- ]?B\b/;
const FRONT_FACE_PATTERN = /\b(FRENTE|FRONT)\b|\b(LADO|LAMINA)[- ]?A\b/;

export function deriveAreaFace(
  code: string | null | undefined,
  name: string | null | undefined,
): 'back' | 'front' | null {
  const haystack = `${code ?? ''} ${name ?? ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (BACK_FACE_PATTERN.test(haystack)) return 'back';
  if (FRONT_FACE_PATTERN.test(haystack)) return 'front';
  return null;
}

export function areaFaceLabel(face: 'back' | 'front' | null): string | null {
  if (face === 'front') return 'Frente';
  if (face === 'back') return 'Verso';
  return null;
}
