import type { PersonalizationArea } from './MultiAreaManager';

/**
 * Foto própria da área (outra vista do produto). Só vale enquanto a foto-base da
 * seleção for a mesma: trocou de produto ou de cor, a área volta à foto-base.
 */
export function areaPhoto(
  area: PersonalizationArea | null | undefined,
  base: string | null | undefined,
): string | undefined {
  return base && area?.photo?.base === base ? area.photo.url : undefined;
}
