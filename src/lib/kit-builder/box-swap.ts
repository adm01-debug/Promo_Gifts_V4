import type { KitBox, KitItemPersonalization } from '@/lib/kit-builder/types';

export interface BoxSwapLoss {
  technique: string | null;
  area: string | null;
  keepsArtwork: boolean;
}

/**
 * L355: descreve o que a troca de embalagem descarta. Só existe perda quando a
 * personalização da caixa tem técnica/área/preço cotados para a embalagem atual;
 * a arte enviada é preservada pela troca (só a área e o preço deixam de valer).
 */
export function describeBoxSwapLoss(
  currentBox: KitBox | null,
  nextBoxId: string,
  box: KitItemPersonalization,
): BoxSwapLoss | null {
  if (!currentBox || currentBox.id === nextBoxId) return null;
  const hasPricedConfig = !!(
    box.techniqueId ||
    box.positionCode ||
    box.positionName ||
    box.position
  );
  if (!hasPricedConfig) return null;
  return {
    technique: box.techniqueName ?? null,
    area: box.positionName ?? box.position ?? null,
    keepsArtwork: !!box.artworkUrl,
  };
}

/** Itens listados no diálogo de confirmação, um por linha perdida. */
export function boxSwapImpactItems(loss: BoxSwapLoss): string[] {
  const items: string[] = [];
  items.push(loss.technique ? `Técnica: ${loss.technique}` : 'Técnica de gravação escolhida');
  items.push(loss.area ? `Área de aplicação: ${loss.area}` : 'Área de aplicação escolhida');
  items.push('Preço da gravação cotado para a embalagem anterior');
  if (loss.keepsArtwork) items.push('A arte enviada continua anexada');
  return items;
}
