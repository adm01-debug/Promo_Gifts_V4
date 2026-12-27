/** Efeito da gravação do fornecedor no item do orçamento (sem leitura de banco). */
import type { EngravingFields, EngravingReason, ItemEngraving } from './types';

export interface EngravingItem extends EngravingFields {
  id?: string;
  product_id: string;
  product_variant_id?: string | null;
  quantity: number;
  unit_price: number;
  personalizations?: ReadonlyArray<{ technique_id: string }>;
}

export interface EngravingPatch extends EngravingFields {
  unit_price?: number;
  /** Só vem vazio: a gravação da Promo sai da peça quando o fornecedor grava. */
  personalizations?: [];
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Preço do item sem a diferença do fornecedor, que já vem somada no `unit_price`. */
export function baseUnitPrice(item: EngravingItem): number {
  const extra = item.engraving_source === 'fornecedor' ? (item.engraving_sale_unit_extra ?? 0) : 0;
  return round2(item.unit_price - extra);
}

export const isSupplierApplicable = (result: ItemEngraving): boolean =>
  result.mode === 'inclusa' && result.bloqueio === null;

export function applySupplierEngraving(item: EngravingItem, result: ItemEngraving): EngravingPatch {
  const extra = result.sale_unit_extra ?? 0;
  return {
    engraving_source: 'fornecedor',
    engraving_reason: null,
    engraving_reason_text: null,
    engraving_rule_id: result.rule_id,
    engraving_sale_unit_extra: extra,
    unit_price: round2(baseUnitPrice(item) + extra),
    personalizations: [],
  };
}

export function switchToPromoEngraving(
  item: EngravingItem,
  reason: EngravingReason,
  reasonText: string,
): EngravingPatch {
  return {
    engraving_source: 'promo',
    engraving_reason: reason,
    engraving_reason_text: reason === 'outro' ? reasonText.trim() : null,
    engraving_sale_unit_extra: 0,
    unit_price: baseUnitPrice(item),
  };
}

function clearSupplierEngraving(item: EngravingItem): EngravingPatch {
  return {
    engraving_source: null,
    engraving_reason: null,
    engraving_reason_text: null,
    engraving_rule_id: null,
    engraving_sale_unit_extra: null,
    unit_price: baseUnitPrice(item),
  };
}

/**
 * O que muda sozinho quando a resposta do banco chega. `null` = nada a fazer.
 * Quem escolheu gravar por fora não é alterado, e gravação já configurada pelo
 * vendedor só sai por escolha dele.
 */
export function syncEngravingPatch(
  item: EngravingItem,
  result: ItemEngraving,
): EngravingPatch | null {
  if (item.engraving_source === 'promo') return null;
  const hasOwn = (item.personalizations?.length ?? 0) > 0;
  if (item.engraving_source !== 'fornecedor') {
    return isSupplierApplicable(result) && !hasOwn ? applySupplierEngraving(item, result) : null;
  }
  if (!isSupplierApplicable(result)) return clearSupplierEngraving(item);
  const same =
    !hasOwn &&
    item.engraving_rule_id === result.rule_id &&
    item.engraving_sale_unit_extra === (result.sale_unit_extra ?? 0);
  return same ? null : applySupplierEngraving(item, result);
}

export function withItemEngraving<T extends EngravingItem>(
  items: readonly T[],
  index: number,
  patch: EngravingPatch,
): T[] {
  return items.map((item, i) => {
    if (i !== index) return item;
    // Sem as gravações, o custo e o sinalizador lidos do banco ficam velhos.
    const cleared = patch.personalizations
      ? { has_personalization: undefined, personalization_cost: undefined }
      : {};
    return { ...item, ...cleared, ...patch };
  });
}

/** Muda quando algo que entra na conta da gravação muda. */
export function engravingSignature(item: EngravingItem): string {
  const techniques = (item.personalizations ?? []).map((p) => p.technique_id).sort();
  return [item.product_id, item.product_variant_id ?? '', item.quantity, ...techniques].join('|');
}

/** Campos que vão junto do item ao salvar; item nunca avaliado não manda nada. */
export function engravingPayload(item: EngravingFields): EngravingFields {
  if (item.engraving_source === undefined) return {};
  return {
    engraving_source: item.engraving_source,
    engraving_reason: item.engraving_reason ?? null,
    engraving_reason_text: item.engraving_reason_text ?? null,
    engraving_rule_id: item.engraving_rule_id ?? null,
    engraving_sale_unit_extra: item.engraving_sale_unit_extra ?? null,
  };
}
