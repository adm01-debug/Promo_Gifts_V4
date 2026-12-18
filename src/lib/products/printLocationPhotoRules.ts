/**
 * De-para: local interno de gravação (print_area_techniques.location_code) → posição do
 * fornecedor Spot (product_print_positions.location), para achar a foto da área de gravação.
 *
 * Regras validadas pelo dono em 16/12/2026
 * (_docs/Promo_Gifts_V4/DE-PARA-LOCAIS-GRAVACAO-SPOT-PARA-VALIDAR-2026-12-16.md).
 * Só casos sem dúvida: se os nomes da regra caem em mais de um componente/local do produto
 * (ex.: kit com "Bolsa - Frente" e "Esferográfica - Corpo"), não há foto.
 * Posição repetida com tamanhos/técnicas diferentes é o mesmo local: vale a primeira.
 * Sem regra: Gomo 5 a 8, mangas e lâmina (a Spot não publica posição equivalente).
 */
import {
  pickAreaPhoto,
  type PickedAreaPhoto,
  type PrintPositionPhoto,
} from '@/hooks/products/usePrintPositionPhotos';
import type { SupplierPrintPosition } from '@/hooks/products/useProductPrintPositions';

export const LOCATION_PHOTO_RULES: Readonly<Record<string, readonly string[]>> = {
  'LADO-A': ['frente', 'corpo'],
  'LADO-B': ['verso', 'corpo 2'],
  '360': ['corpo'],
  CIRCULAR: ['corpo', 'corpo do copo'],
  CLIP: ['clipe'],
  'GOMO-1': ['gomo 1'],
  'GOMO-2': ['gomo 2'],
  'GOMO-3': ['gomo 3'],
  'GOMO-4': ['gomo 4'],
  FRENTE: ['peito', 'frente'],
  COSTAS: ['verso superior'],
  PLAQUINHA: ['placa'],
};

const norm = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Posição do fornecedor que corresponde ao local interno, ou null quando não há regra ou há dúvida. */
export function matchSupplierPosition(
  locationCode: string,
  positions: SupplierPrintPosition[],
): SupplierPrintPosition | null {
  const nomes = LOCATION_PHOTO_RULES[(locationCode ?? '').trim().toUpperCase()];
  if (!nomes) return null;
  const candidatas = positions.filter((p) => nomes.includes(norm(p.local)));
  if (candidatas.length === 0) return null;
  const distintos = new Set(candidatas.map((p) => `${norm(p.componente)}|${norm(p.local)}`));
  const primeira = candidatas[0];
  return distintos.size === 1 && primeira ? primeira : null;
}

/** Foto da área de gravação para um local interno, na cor escolhida quando existir. */
export function pickLocationPhoto(
  locationCode: string,
  positions: SupplierPrintPosition[],
  photos: PrintPositionPhoto[],
  colorCode?: string | null,
): PickedAreaPhoto | null {
  const posicao = matchSupplierPosition(locationCode, positions);
  return posicao ? pickAreaPhoto(posicao.arquivosArea, photos, colorCode) : null;
}
