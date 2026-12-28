/** Regras puras da administração: nível, precedência, conflito e campos do formulário. */
import { formatIsoDate, todayInSaoPaulo } from '@/lib/lead-time/formatDate';
import { RULE_LEVELS, type RuleLevel, type SupplyRule, type SupplyRuleInput } from './types';

type RuleTarget = Pick<
  SupplyRule,
  'product_group_id' | 'product_id' | 'supplier_id' | 'technique_group'
>;

export function ruleLevel(rule: RuleTarget): RuleLevel {
  if (rule.product_id) return rule.technique_group ? 'produto_tecnica' : 'produto';
  if (rule.product_group_id) return rule.technique_group ? 'grupo_tecnica' : 'grupo';
  return rule.technique_group ? 'fornecedor_tecnica' : 'fornecedor';
}

/** 1 = a mais específica, que vence as demais. */
export const rulePriority = (rule: RuleTarget): number => RULE_LEVELS.indexOf(ruleLevel(rule)) + 1;

export function isRuleInForce(rule: SupplyRule, today: string): boolean {
  if (!rule.is_active) return false;
  if (rule.valid_from && rule.valid_from > today) return false;
  return !rule.valid_until || rule.valid_until >= today;
}

export function ruleStatusLabel(rule: SupplyRule, today: string): string {
  if (!rule.is_active) return 'Desligada';
  if (isRuleInForce(rule, today)) return 'Valendo';
  return rule.valid_until && rule.valid_until < today ? 'Vencida' : 'Agendada';
}

export function rulePeriodLabel(rule: SupplyRule): string {
  if (!rule.valid_from && !rule.valid_until) return 'sem prazo de validade';
  const from = rule.valid_from ? `de ${formatIsoDate(rule.valid_from)}` : '';
  const until = rule.valid_until ? `até ${formatIsoDate(rule.valid_until)}` : '';
  return `${from} ${until}`.trim();
}

const periodsOverlap = (a: SupplyRuleInput, b: SupplyRuleInput): boolean =>
  (!a.valid_until || !b.valid_from || a.valid_until >= b.valid_from) &&
  (!b.valid_until || !a.valid_from || b.valid_until >= a.valid_from);

/** Outra regra ativa do mesmo nível, alvo e período: o banco recusa. */
export function findConflictingRule(
  draft: SupplyRuleInput,
  rules: readonly SupplyRule[],
  selfId: string | null,
): SupplyRule | null {
  if (!draft.is_active) return null;
  return (
    rules.find(
      (rule) =>
        rule.id !== selfId &&
        rule.is_active &&
        rule.supplier_id === draft.supplier_id &&
        rule.product_id === draft.product_id &&
        rule.product_group_id === draft.product_group_id &&
        rule.technique_group === draft.technique_group &&
        periodsOverlap(rule, draft),
    ) ?? null
  );
}

/** As duas podem valer para o mesmo item? Entre produto e grupo, depende de quem está no grupo. */
function mayShareItem(a: RuleTarget, b: RuleTarget): boolean {
  if (a.supplier_id !== b.supplier_id) return false;
  if (a.technique_group && b.technique_group && a.technique_group !== b.technique_group)
    return false;
  if (a.product_id && b.product_id) return a.product_id === b.product_id;
  if (a.product_group_id && b.product_group_id) return a.product_group_id === b.product_group_id;
  return true;
}

/** Regras em vigor que disputam os mesmos itens com o rascunho. */
export function competingRules(
  draft: SupplyRuleInput,
  rules: readonly SupplyRule[],
  selfId: string | null,
  today: string,
): { beats: SupplyRule[]; losesTo: SupplyRule[] } {
  const own = rulePriority(draft);
  const others = rules.filter(
    (rule) => rule.id !== selfId && isRuleInForce(rule, today) && mayShareItem(draft, rule),
  );
  return {
    beats: others.filter((rule) => rulePriority(rule) > own),
    losesTo: others.filter((rule) => rulePriority(rule) < own),
  };
}

export type RuleScope = 'fornecedor' | 'grupo' | 'produto';

export interface RuleForm {
  supplierId: string;
  scope: RuleScope;
  productId: string;
  productGroupId: string;
  techniqueGroup: string;
  mode: SupplyRule['mode'];
  includedText: string;
  priceSource: NonNullable<SupplyRule['price_source']>;
  pricePercent: string;
  minQuantity: string;
  maxEngravings: string;
  leadDays: string;
  maxColors: string;
  maxWidth: string;
  maxHeight: string;
  validFrom: string;
  validUntil: string;
  note: string;
}

const str = (value: number | null): string => (value === null ? '' : String(value));

export function ruleToForm(rule: SupplyRule | null, supplierId: string): RuleForm {
  return {
    supplierId: rule?.supplier_id ?? supplierId,
    scope: rule?.product_id ? 'produto' : rule?.product_group_id ? 'grupo' : 'fornecedor',
    productId: rule?.product_id ?? '',
    productGroupId: rule?.product_group_id ?? '',
    techniqueGroup: rule?.technique_group ?? '',
    mode: rule?.mode ?? 'inclusa',
    includedText: rule?.included_text ?? '',
    priceSource: rule?.price_source ?? 'fornecedor',
    pricePercent: str(rule?.price_percent ?? null),
    minQuantity: str(rule?.min_quantity ?? null),
    maxEngravings: String(rule?.max_engravings ?? 1),
    leadDays: str(rule?.supplier_lead_days ?? null),
    maxColors: str(rule?.max_colors ?? null),
    maxWidth: str(rule?.max_width_cm ?? null),
    maxHeight: str(rule?.max_height_cm ?? null),
    validFrom: rule?.valid_from ?? todayInSaoPaulo(),
    validUntil: rule?.valid_until ?? '',
    note: rule?.note ?? '',
  };
}

/** Vazio = sem limite (`null`); texto inválido = `undefined`. */
function optionalNumber(value: string, integer: boolean): number | null | undefined {
  const clean = value.trim().replace(',', '.');
  if (!clean) return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return integer && !Number.isInteger(parsed) ? undefined : parsed;
}

export function parseRuleForm(
  form: RuleForm,
  isActive: boolean,
): { error: string } | { input: SupplyRuleInput } {
  if (!form.supplierId) return { error: 'Escolha o fornecedor.' };
  if (form.scope === 'produto' && !form.productId) return { error: 'Escolha o produto.' };
  if (form.scope === 'grupo' && !form.productGroupId)
    return { error: 'Escolha o grupo de produtos.' };
  const inclusa = form.mode === 'inclusa';
  const includedText = form.includedText.trim();
  if (includedText.length > 300)
    return { error: 'O texto do que vem gravado passa de 300 letras.' };

  const percent = inclusa && form.priceSource === 'percentual';
  const pricePercent = percent ? optionalNumber(form.pricePercent, false) : null;
  if (percent && (!pricePercent || pricePercent > 100)) {
    return { error: 'Informe o percentual, de mais de 0 até 100.' };
  }
  const maxEngravings = optionalNumber(form.maxEngravings, true);
  if (!maxEngravings || maxEngravings > 10) {
    return { error: 'O número de gravações inclusas vai de 1 a 10.' };
  }
  const minQuantity = optionalNumber(form.minQuantity, true);
  const leadDays = form.leadDays.trim() === '0' ? 0 : optionalNumber(form.leadDays, true);
  const maxColors = optionalNumber(form.maxColors, true);
  const maxWidth = optionalNumber(form.maxWidth, false);
  const maxHeight = optionalNumber(form.maxHeight, false);
  if (
    minQuantity === undefined ||
    leadDays === undefined ||
    maxColors === undefined ||
    maxWidth === undefined ||
    maxHeight === undefined
  ) {
    return {
      error: 'Quantidade, prazo e cores são números inteiros; medidas, números maiores que zero.',
    };
  }
  if (leadDays !== null && leadDays > 365) return { error: 'O prazo vai até 365 dias úteis.' };
  if (!form.validFrom) return { error: 'Informe a partir de quando vale.' };
  if (form.validUntil && form.validUntil < form.validFrom) {
    return { error: 'O fim da validade é antes do começo.' };
  }

  return {
    input: {
      supplier_id: form.supplierId,
      product_id: form.scope === 'produto' ? form.productId : null,
      product_group_id: form.scope === 'grupo' ? form.productGroupId : null,
      technique_group: form.techniqueGroup || null,
      mode: form.mode,
      included_text: inclusa ? includedText || null : null,
      // A coluna não aceita vazio e só tem percentual quando a origem é percentual.
      price_source: inclusa ? form.priceSource : 'fornecedor',
      price_percent: pricePercent ?? null,
      min_quantity: minQuantity,
      max_engravings: maxEngravings,
      supplier_lead_days: leadDays,
      max_colors: maxColors,
      max_width_cm: maxWidth,
      max_height_cm: maxHeight,
      valid_from: form.validFrom,
      valid_until: form.validUntil || null,
      is_active: isActive,
      note: form.note.trim() || null,
    },
  };
}
