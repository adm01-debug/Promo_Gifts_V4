/** Efeito da gravação do fornecedor no item do orçamento (sem leitura de banco). */
import type { EngravingFields, EngravingReason, EngravingTerms, ItemEngraving } from './types';

export interface EngravingPersonalization {
  technique_id: string;
  technique_name?: string;
  location_name?: string;
  colors_count?: number;
  positions_count?: number;
  width_cm?: number;
  height_cm?: number;
  setup_cost?: number;
  unit_cost?: number;
  total_cost?: number;
  /** Esta gravação já vem do fornecedor: a Promo não cobra. */
  supplier_engraved?: boolean;
}

export interface EngravingItem extends EngravingFields {
  id?: string;
  product_id: string;
  product_variant_id?: string | null;
  quantity: number;
  unit_price: number;
  personalizations?: readonly EngravingPersonalization[];
}

export interface EngravingPatch extends EngravingFields {
  unit_price?: number;
  personalizations?: EngravingPersonalization[];
}

/** Grupo da técnica de cada `technique_id` já consultado. */
export type TechniqueGroups = ReadonlyMap<string, string | null>;

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Preço do item sem a diferença do fornecedor, que já vem somada no `unit_price`. */
export function baseUnitPrice(item: EngravingItem): number {
  const extra = item.engraving_source === 'fornecedor' ? (item.engraving_sale_unit_extra ?? 0) : 0;
  return round2(item.unit_price - extra);
}

export const isSupplierApplicable = (result: ItemEngraving): boolean =>
  result.mode === 'inclusa' && result.bloqueio === null;

/** As condições que o servidor vai guardar, para avisar antes de salvar. */
function termsFromResult(result: ItemEngraving, group: string | null): EngravingTerms {
  return {
    technique_groups:
      result.origem.endsWith('_tecnica') && group ? [group] : result.technique_groups,
    max_engravings: result.max_engravings,
    max_colors: result.max_colors,
    max_width_cm: result.max_width_cm,
    max_height_cm: result.max_height_cm,
    supplier_lead_days: result.supplier_lead_days,
  };
}

export function applySupplierEngraving(
  item: EngravingItem,
  result: ItemEngraving,
  group: string | null,
): EngravingPatch {
  const extra = result.sale_unit_extra ?? 0;
  const patch: EngravingPatch = {
    engraving_source: 'fornecedor',
    engraving_technique_group: group,
    engraving_reason: null,
    engraving_reason_text: null,
    engraving_rule_id: result.rule_id,
    engraving_sale_unit_extra: extra,
    engraving_included_text: result.included_text,
    engraving_terms: termsFromResult(result, group),
    unit_price: round2(baseUnitPrice(item) + extra),
  };
  // Ao passar para o fornecedor, decide de novo quais gravações são dele.
  if (item.engraving_source !== 'fornecedor' && item.personalizations?.length) {
    patch.personalizations = item.personalizations.map((p) => ({
      ...p,
      supplier_engraved: undefined,
    }));
  }
  return patch;
}

const NO_SUPPLIER = {
  engraving_rule_id: null,
  engraving_sale_unit_extra: null,
  engraving_included_text: null,
  engraving_terms: null,
} as const;

export function switchToPromoEngraving(
  item: EngravingItem,
  reason: EngravingReason,
  reasonText: string,
): EngravingPatch {
  return {
    ...NO_SUPPLIER,
    engraving_source: 'promo',
    engraving_reason: reason,
    engraving_reason_text: reason === 'outro' ? reasonText.trim() : null,
    unit_price: baseUnitPrice(item),
  };
}

function clearSupplierEngraving(item: EngravingItem): EngravingPatch {
  return {
    ...NO_SUPPLIER,
    engraving_source: null,
    engraving_technique_group: null,
    engraving_reason: null,
    engraving_reason_text: null,
    unit_price: baseUnitPrice(item),
  };
}

const termsKey = (terms: EngravingTerms | null | undefined): string =>
  terms
    ? [
        [...terms.technique_groups].sort().join(','),
        terms.max_engravings,
        terms.max_colors,
        terms.max_width_cm,
        terms.max_height_cm,
        terms.supplier_lead_days,
      ].join('|')
    : '';

/**
 * O que muda sozinho quando a resposta do banco chega. `null` = nada a fazer.
 * Quem escolheu gravar por fora não é alterado, e item com gravação já
 * configurada só passa para o fornecedor por escolha do vendedor.
 */
export function syncEngravingPatch(
  item: EngravingItem,
  result: ItemEngraving,
  group: string | null,
): EngravingPatch | null {
  if (item.engraving_source === 'promo') return null;
  if (item.engraving_source !== 'fornecedor') {
    const hasOwn = (item.personalizations?.length ?? 0) > 0;
    return isSupplierApplicable(result) && !hasOwn
      ? applySupplierEngraving(item, result, group)
      : null;
  }
  if (!isSupplierApplicable(result)) return clearSupplierEngraving(item);
  const next = applySupplierEngraving(item, result, group);
  const same =
    item.engraving_rule_id === next.engraving_rule_id &&
    item.engraving_sale_unit_extra === next.engraving_sale_unit_extra &&
    item.engraving_included_text === next.engraving_included_text &&
    termsKey(item.engraving_terms) === termsKey(next.engraving_terms);
  return same ? null : next;
}

const positions = (p: EngravingPersonalization) => Math.max(p.positions_count ?? 1, 1);

/**
 * Por que uma gravação não cabe no que o fornecedor inclui. Vazio = cabe.
 * `blankIsProblem`: medida em branco com limite pede aprovação, mas não faz a
 * gravação deixar de ser do fornecedor.
 */
export function supplierFitProblems(
  terms: EngravingTerms,
  p: EngravingPersonalization,
  group: string | null,
  blankIsProblem = true,
): string[] {
  const problems: string[] = [];
  if (!group || !terms.technique_groups.includes(group)) {
    problems.push('o fornecedor não faz esta técnica');
  }
  if (terms.max_colors !== null && !((p.colors_count ?? 1) <= terms.max_colors)) {
    problems.push(`tem mais de ${terms.max_colors} cor(es)`);
  }
  const sides = [
    ['a largura', p.width_cm, terms.max_width_cm],
    ['a altura', p.height_cm, terms.max_height_cm],
  ] as const;
  for (const [label, value, max] of sides) {
    if (max === null) continue;
    if (value && value > max) problems.push(`${label} passa de ${max} cm`);
    else if (!value && blankIsProblem) problems.push(`falta informar ${label} (máximo ${max} cm)`);
  }
  return problems;
}

/** Posições marcadas como do fornecedor. */
export const supplierPositions = (item: EngravingItem): number =>
  (item.personalizations ?? [])
    .filter((p) => p.supplier_engraved)
    .reduce((sum, p) => sum + positions(p), 0);

const free = { setup_cost: 0, unit_cost: 0, total_cost: 0 } as const;
const charges = (p: EngravingPersonalization) => !!(p.setup_cost || p.unit_cost || p.total_cost);

/** Gravação nossa sem preço: saiu do fornecedor e precisa ser calculada. */
export const needsPrice = (p: EngravingPersonalization): boolean =>
  p.supplier_engraved === false && !p.total_cost;

/**
 * Mantém cada gravação coerente com a origem do item: as do fornecedor não têm
 * custo; as primeiras que cabem são dele e as demais são nossas. `null` = nada
 * muda (ou ainda falta saber a técnica).
 */
export function normalizePersonalizations(
  item: EngravingItem,
  groups: TechniqueGroups,
): EngravingPersonalization[] | null {
  const terms = item.engraving_source === 'fornecedor' ? item.engraving_terms : null;
  let used = supplierPositions(item);
  let changed = false;
  const next = (item.personalizations ?? []).map((p) => {
    let { supplier_engraved: flag } = p;
    if (item.engraving_source === 'fornecedor') {
      if (flag === undefined && terms && groups.has(p.technique_id)) {
        const group = groups.get(p.technique_id) ?? null;
        flag =
          used + positions(p) <= terms.max_engravings &&
          supplierFitProblems(terms, p, group, false).length === 0;
        if (flag) used += positions(p);
      }
    } else if (flag) {
      flag = false;
    }
    const zero = flag === true && charges(p);
    if (flag === p.supplier_engraved && !zero) return p;
    changed = true;
    return { ...p, supplier_engraved: flag, ...(flag ? free : {}) };
  });
  return changed ? next : null;
}

export function setSupplierEngraved(
  item: EngravingItem,
  index: number,
  value: boolean,
): EngravingPatch {
  return {
    personalizations: (item.personalizations ?? []).map((p, i) =>
      i === index ? { ...p, supplier_engraved: value, ...(value ? free : {}) } : p,
    ),
  };
}

export function withItemEngraving<T extends EngravingItem>(
  items: readonly T[],
  index: number,
  patch: EngravingPatch,
): T[] {
  return items.map((item, i) => {
    if (i !== index) return item;
    // Com as gravações mudadas, o custo e o sinalizador lidos do banco ficam velhos.
    const cleared = patch.personalizations
      ? { has_personalization: undefined, personalization_cost: undefined }
      : {};
    return { ...item, ...cleared, ...patch };
  });
}

/** Muda quando algo que o servidor considera na conta da gravação muda. */
export function engravingSignature(item: EngravingItem): string {
  if (item.engraving_source) {
    return [
      item.product_id,
      item.quantity,
      item.engraving_technique_group ?? '',
      item.engraving_source,
    ].join('|');
  }
  const techniques = (item.personalizations ?? []).map((p) => p.technique_id).sort();
  return [item.product_id, item.product_variant_id ?? '', item.quantity, ...techniques].join('|');
}

/**
 * O que a tela manda ao salvar; regra, acréscimo, texto e condições o servidor
 * preenche. Item nunca avaliado não manda nada.
 */
export function engravingPayload(item: EngravingFields): EngravingFields {
  if (item.engraving_source === undefined) return {};
  return {
    engraving_source: item.engraving_source,
    engraving_technique_group: item.engraving_technique_group ?? null,
    engraving_reason: item.engraving_reason ?? null,
    engraving_reason_text: item.engraving_reason_text ?? null,
  };
}

export function personalizationEngravingPayload(p: { supplier_engraved?: boolean }): {
  supplier_engraved?: boolean;
} {
  return p.supplier_engraved === undefined ? {} : { supplier_engraved: p.supplier_engraved };
}
