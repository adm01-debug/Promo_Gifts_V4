import type { KitItemPersonalization } from './types';

/**
 * FT-107 — personalização da linha está concluída: técnica escolhida, área
 * precificada para a quantidade atual e preço firme acima de zero.
 *
 * Única de propósito. A condição vivia duplicada em dois lugares de
 * `PersonalizationConfig.tsx` — o "Resumo da personalização" e a lista "Itens do
 * seu kit" — e as cópias divergiram: a da lista não tinha o termo
 * `estimatedPrice > 0`, então a mesma linha aparecia como "Personalização
 * concluída" em verde na lista e como "Inválido" no resumo. O orçamento nunca
 * saía errado (o gate de `useKitBuilderQuote.ts:212` e o `isValid` seguram); era
 * mensagem contraditória na mesma tela. Com uma função só, não divergem de novo.
 *
 * Vive em `src/lib/kit-builder/` e não dentro do componente porque
 * `PersonalizationConfig.tsx` já está muito acima do limite de 500 linhas do
 * ratchet de tamanho de arquivo (`scripts/check-file-size-baseline.mjs`).
 */
export function isPersonalizationConfigured(
  personalization: Pick<
    KitItemPersonalization,
    'enabled' | 'estimatedPrice' | 'pricedQuantity' | 'techniqueId' | 'totalPrice'
  >,
  quantity: number,
): boolean {
  return (
    personalization.enabled &&
    Boolean(personalization.techniqueId) &&
    Number.isFinite(personalization.estimatedPrice) &&
    (personalization.estimatedPrice ?? 0) > 0 &&
    Number.isFinite(personalization.totalPrice) &&
    personalization.pricedQuantity === quantity
  );
}
