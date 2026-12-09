/**
 * Modelo das regras de tag automática (`public.auto_tag_rules`).
 *
 * O motor `fn_apply_auto_tag_rules` só avalia 6 tipos e ignora `condition_field`:
 *  - keyword/material/category/technique: operador `contains` (texto);
 *  - price: `less_than`, `greater_than`, `between` (cost_price, senão suggested_price);
 *  - stock: `greater_than`, `equals`, `less_than` (estoque inteiro).
 * Regras com outros tipos (name_match, category_match, technique_match) existem no banco mas o motor
 * nunca as avalia: a tela as mostra como "não avaliada" e não deixa criá-las.
 */

export const ENGINE_RULE_TYPES = [
  'keyword',
  'material',
  'category',
  'technique',
  'price',
  'stock',
] as const;
export type EngineRuleType = (typeof ENGINE_RULE_TYPES)[number];

export const RULE_TYPE_LABEL: Record<EngineRuleType, string> = {
  keyword: 'Palavra no nome/descrição',
  material: 'Material',
  category: 'Categoria',
  technique: 'Técnica de gravação',
  price: 'Faixa de preço',
  stock: 'Estoque',
};

export const OPERATOR_LABEL: Record<string, string> = {
  contains: 'contém',
  less_than: 'menor que',
  greater_than: 'maior que',
  between: 'entre',
  equals: 'igual a',
};

export const OPERATORS_BY_TYPE: Record<EngineRuleType, readonly string[]> = {
  keyword: ['contains'],
  material: ['contains'],
  category: ['contains'],
  technique: ['contains'],
  price: ['less_than', 'greater_than', 'between'],
  stock: ['greater_than', 'equals', 'less_than'],
};

/** Campo informativo gravado junto da regra (o motor não o lê, mas as 77 regras atuais o usam). */
export const CONDITION_FIELD_BY_TYPE: Record<EngineRuleType, string> = {
  keyword: 'name_description',
  material: 'material_name',
  category: 'category_name',
  technique: 'technique_name',
  price: 'base_price',
  stock: 'stock_quantity',
};

export function isEngineRuleType(value: string): value is EngineRuleType {
  return (ENGINE_RULE_TYPES as readonly string[]).includes(value);
}

export interface AutoTagRuleForm {
  rule_name: string;
  rule_type: EngineRuleType;
  condition_operator: string;
  condition_value: string;
  condition_value_max: string;
  tag_slug: string;
  priority: string;
  is_active: boolean;
}

export type AutoTagRuleErrors = Partial<Record<keyof AutoTagRuleForm, string>>;

export const EMPTY_RULE_FORM: AutoTagRuleForm = {
  rule_name: '',
  rule_type: 'keyword',
  condition_operator: 'contains',
  condition_value: '',
  condition_value_max: '',
  tag_slug: '',
  priority: '100',
  is_active: true,
};

function parseNumber(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Valida a regra com as mesmas exigências do motor. Um valor que o Postgres não consegue converter
 * (`'abc'::numeric`) faria o motor falhar para o produto inteiro, por isso é barrado aqui.
 */
export function validateAutoTagRule(
  form: AutoTagRuleForm,
  knownTagSlugs: ReadonlySet<string>,
): AutoTagRuleErrors {
  const errors: AutoTagRuleErrors = {};

  if (form.rule_name.trim() === '') errors.rule_name = 'Informe um nome para a regra.';

  if (!OPERATORS_BY_TYPE[form.rule_type].includes(form.condition_operator)) {
    errors.condition_operator = 'Operador inválido para este tipo de regra.';
  }

  if (form.tag_slug === '') errors.tag_slug = 'Escolha a tag que a regra aplica.';
  else if (!knownTagSlugs.has(form.tag_slug)) errors.tag_slug = 'Essa tag não existe ou está inativa.';

  const priority = parseNumber(form.priority);
  if (priority === null || !Number.isInteger(priority) || priority < 0) {
    errors.priority = 'Prioridade deve ser um número inteiro, a partir de 0.';
  }

  if (form.rule_type === 'price') {
    const min = parseNumber(form.condition_value);
    if (min === null) errors.condition_value = 'Informe um valor numérico.';
    if (form.condition_operator === 'between') {
      const max = parseNumber(form.condition_value_max);
      if (max === null) errors.condition_value_max = 'Informe o valor máximo.';
      else if (min !== null && max < min) {
        errors.condition_value_max = 'O máximo deve ser maior ou igual ao mínimo.';
      }
    }
  } else if (form.rule_type === 'stock') {
    const n = parseNumber(form.condition_value);
    if (n === null || !Number.isInteger(n)) errors.condition_value = 'Informe um número inteiro.';
  } else if (form.condition_value.trim() === '') {
    errors.condition_value = 'Informe o texto a procurar.';
  }

  return errors;
}

/** Converte o formulário (já validado) na linha enviada ao banco. */
export function toRulePayload(form: AutoTagRuleForm) {
  const isNumeric = form.rule_type === 'price' || form.rule_type === 'stock';
  const value = isNumeric ? String(parseNumber(form.condition_value)) : form.condition_value.trim();
  const needsMax = form.rule_type === 'price' && form.condition_operator === 'between';
  return {
    rule_name: form.rule_name.trim(),
    rule_type: form.rule_type,
    condition_field: CONDITION_FIELD_BY_TYPE[form.rule_type],
    condition_operator: form.condition_operator,
    condition_value: value,
    condition_value_max: needsMax ? String(parseNumber(form.condition_value_max)) : null,
    tag_slug: form.tag_slug,
    priority: Number(parseNumber(form.priority)),
    is_active: form.is_active,
  };
}

export interface AutoTagRuleRow {
  id: string;
  rule_name: string;
  rule_type: string;
  condition_field: string | null;
  condition_operator: string | null;
  condition_value: string | null;
  condition_value_max: string | null;
  tag_slug: string;
  priority: number | null;
  is_active: boolean | null;
}

export function ruleToForm(row: AutoTagRuleRow): AutoTagRuleForm {
  return {
    rule_name: row.rule_name,
    rule_type: isEngineRuleType(row.rule_type) ? row.rule_type : 'keyword',
    condition_operator: row.condition_operator ?? 'contains',
    condition_value: row.condition_value ?? '',
    condition_value_max: row.condition_value_max ?? '',
    tag_slug: row.tag_slug,
    priority: String(row.priority ?? 100),
    is_active: row.is_active ?? true,
  };
}

/** Texto curto da condição, para a coluna "Condição" da tabela. */
export function describeCondition(row: AutoTagRuleRow): string {
  const op = OPERATOR_LABEL[row.condition_operator ?? ''] ?? row.condition_operator ?? '?';
  if (row.condition_operator === 'between') {
    return `${op} ${row.condition_value ?? '?'} e ${row.condition_value_max ?? '?'}`;
  }
  return `${op} ${row.condition_value ?? '?'}`;
}
