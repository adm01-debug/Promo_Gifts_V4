/** Cabe ou não cabe, item a item, contra o que já está na caixa. */
import { checkItemFits } from './volume-calculator';
import { getKitItemLineId, type CompatibilityResult, type KitBox, type KitItem } from './types';

export function withKitCompatibility(
  catalog: KitItem[],
  box: KitBox | null,
  selected: KitItem[],
  /** Linha que vai sair na troca: o substituto é avaliado sem ela, na mesma quantidade. */
  replaceLineId: string | null,
): Array<KitItem & { compatibility: CompatibilityResult | null }> {
  if (!box) return catalog.map((item) => ({ ...item, compatibility: null }));
  const replaced = selected.find((item) => getKitItemLineId(item) === replaceLineId);
  const kept = replaced ? selected.filter((item) => item !== replaced) : selected;
  return catalog.map((item) => ({
    ...item,
    compatibility: checkItemFits(item, box, kept, replaced?.quantity ?? 1),
  }));
}
