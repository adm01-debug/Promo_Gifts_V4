/**
 * Regras puras do cadastro de atributos técnicos (attribute_groups / attribute_definitions).
 * O slug da definição é a chave gravada em product_attributes.attribute_key: por isso é gerado
 * do nome só na criação e não muda depois.
 */
import type { Json } from '@/integrations/supabase/types';
import { slugify } from '@/lib/crm/ramos-catalogo';

export const ATTRIBUTE_DATA_TYPES = ['text', 'number', 'boolean', 'select', 'multiselect'] as const;
export type AttributeDataType = (typeof ATTRIBUTE_DATA_TYPES)[number];

export const ATTRIBUTE_DATA_TYPE_LABELS: Record<AttributeDataType, string> = {
  text: 'Texto',
  number: 'Número',
  boolean: 'Sim / Não',
  select: 'Lista (uma opção)',
  multiselect: 'Lista (várias opções)',
};

export function isAttributeDataType(value: unknown): value is AttributeDataType {
  return ATTRIBUTE_DATA_TYPES.some((t) => t === value);
}

export function isListType(dataType: string | null | undefined): boolean {
  return dataType === 'select' || dataType === 'multiselect';
}

/** Ícones aceitos nos grupos (nomes já gravados em attribute_groups.icon). */
export const GROUP_ICON_OPTIONS = [
  { value: 'cpu', label: 'Especificações' },
  { value: 'ruler', label: 'Dimensões' },
  { value: 'layers', label: 'Materiais' },
  { value: 'zap', label: 'Funcionalidades' },
  { value: 'book', label: 'Papelaria' },
  { value: 'briefcase', label: 'Bolsas' },
  { value: 'coffee', label: 'Garrafas e copos' },
  { value: 'package', label: 'Acessórios' },
] as const;

/** Atributo usa underscore (chave estável de product_attributes), ex.: "tempo_quente". */
export function slugifyAttribute(value: string): string {
  return slugify(value).replace(/-/g, '_');
}

/** possible_values (jsonb) -> lista de textos; aceita array de strings ou de {value|label}. */
export function parsePossibleValues(raw: Json | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' || typeof item === 'number') {
      out.push(String(item));
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      const v = item.value ?? item.label;
      if (typeof v === 'string' || typeof v === 'number') out.push(String(v));
    }
  }
  return out;
}

/** Texto do editor (um valor por linha) -> lista limpa, sem vazios nem duplicados. */
export function normalizePossibleValues(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const v = line.trim();
    const key = v.toLowerCase();
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

export interface DefinitionFormValues {
  name: string;
  display_name: string;
  description: string;
  group_id: string;
  data_type: AttributeDataType;
  unit: string;
  possible_values_text: string;
  is_filterable: boolean;
  is_comparable: boolean;
  is_visible: boolean;
  is_searchable: boolean;
  is_required: boolean;
  is_active: boolean;
  display_order: number;
}

export type FormErrors<T> = Partial<Record<keyof T, string>>;

export function validateDefinition(
  values: DefinitionFormValues,
  opts: { isNew: boolean; takenSlugs: readonly string[] },
): FormErrors<DefinitionFormValues> {
  const errors: FormErrors<DefinitionFormValues> = {};
  if (!values.name.trim()) errors.name = 'Informe o nome';
  else if (opts.isNew) {
    const slug = slugifyAttribute(values.name);
    if (!slug) errors.name = 'Use letras ou números no nome';
    else if (opts.takenSlugs.some((s) => s.toLowerCase() === slug)) {
      errors.name = `Já existe um atributo com a chave "${slug}"`;
    }
  }
  if (!values.display_name.trim()) errors.display_name = 'Informe o rótulo exibido';
  if (!values.group_id) errors.group_id = 'Escolha um grupo';
  if (
    isListType(values.data_type) &&
    normalizePossibleValues(values.possible_values_text).length === 0
  ) {
    errors.possible_values_text = 'Informe ao menos uma opção';
  }
  return errors;
}

export interface GroupFormValues {
  name: string;
  description: string;
  icon: string;
  is_active: boolean;
}

export function validateGroup(
  values: GroupFormValues,
  opts: { isNew: boolean; takenSlugs: readonly string[] },
): FormErrors<GroupFormValues> {
  const errors: FormErrors<GroupFormValues> = {};
  if (!values.name.trim()) errors.name = 'Informe o nome';
  else if (opts.isNew) {
    const slug = slugify(values.name);
    if (!slug) errors.name = 'Use letras ou números no nome';
    else if (opts.takenSlugs.some((s) => s.toLowerCase() === slug)) {
      errors.name = `Já existe um grupo com a chave "${slug}"`;
    }
  }
  return errors;
}

/** Grupo com definições ativas não pode ser desativado: mover ou desativar antes. */
export function activeDefinitionsInGroup(
  groupId: string,
  definitions: ReadonlyArray<{ group_id: string | null; is_active: boolean | null }>,
): number {
  return definitions.filter((d) => d.group_id === groupId && d.is_active !== false).length;
}

/** Mensagem amigável para falha de escrita (RLS 42501, UNIQUE 23505). */
export function describeWriteError(error: unknown): string {
  const e = (error ?? {}) as { code?: string; message?: string };
  if (e.code === '42501' || /row-level security|permission denied/i.test(e.message ?? '')) {
    return 'Sem permissão: só administradores da organização podem alterar atributos.';
  }
  if (e.code === '23505') return 'Já existe um registro com essa chave nesta organização.';
  return 'Não foi possível salvar. Tente novamente.';
}

/** Troca a ordem de dois itens vizinhos e devolve os pares id -> nova display_order a gravar. */
export function reorderPairs<T extends { id: string; display_order: number | null }>(
  items: readonly T[],
  index: number,
  direction: -1 | 1,
): Array<{ id: string; display_order: number }> {
  const target = index + direction;
  if (index < 0 || target < 0 || index >= items.length || target >= items.length) return [];
  const sorted = items.map((it, i) => ({ id: it.id, order: i + 1 }));
  const a = sorted[index];
  const b = sorted[target];
  if (!a || !b) return [];
  return [
    { id: a.id, display_order: b.order },
    { id: b.id, display_order: a.order },
  ];
}
