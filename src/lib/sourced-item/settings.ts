/** Campos de `sourced_item_settings` na tela do administrador e a conferência deles. */
import type { SourcedSettings } from './admin';

type NumberKey = Exclude<keyof SourcedSettings, 'cost_entry'>;

/** Limites iguais aos do banco. */
export const SETTINGS_FIELDS: {
  key: NumberKey;
  label: string;
  explanation: string;
  min: number;
  max: number;
  integer: boolean;
}[] = [
  {
    key: 'photo_above',
    label: 'Foto obrigatória acima de (R$)',
    explanation:
      'Acima deste total o item só sai com preço se tiver a foto do orçamento do fornecedor. A conta soma os itens sem foto do orçamento.',
    min: 0,
    max: 9_999_999_999,
    integer: false,
  },
  {
    key: 'min_similar',
    label: 'Parecidos necessários no catálogo',
    explanation:
      'Com menos produtos parecidos do que isto o sistema não tem com o que comparar e pede a foto.',
    min: 0,
    max: 30,
    integer: true,
  },
  {
    key: 'cost_valid_days',
    label: 'Validade da cotação (dias)',
    explanation: 'Depois deste prazo o valor informado vence e precisa ser confirmado de novo.',
    min: 1,
    max: 365,
    integer: true,
  },
  {
    key: 'confirm_tolerance_percent',
    label: 'Folga na confirmação de Compras (%)',
    explanation:
      'Se Compras confirmar até este percentual acima do informado, o pedido segue sem mudar o preço.',
    min: 0,
    max: 100,
    integer: false,
  },
  {
    key: 'floor_discount_percent',
    label: 'Desconto no item sem pedir aprovação (%)',
    explanation:
      'Desconto maior que este no item cotado pede a aprovação do Coordenador Comercial.',
    min: 0,
    max: 100,
    integer: false,
  },
  {
    key: 'purchase_hours',
    label: 'Prazo de Compras (horas úteis)',
    explanation: 'Prazo para Compras responder um pedido de cotação.',
    min: 1,
    max: 200,
    integer: true,
  },
];

export const COST_ENTRY = [
  { value: 'liberados', label: 'Só quem for liberado abaixo' },
  { value: 'todos', label: 'Todos os vendedores' },
] as const;

export type SettingsDraft = Partial<Record<NumberKey, string>> & {
  cost_entry?: SourcedSettings['cost_entry'];
};

/** Junta o digitado ao gravado; `null` quando algum campo está fora do limite. */
export function mergeSettings(
  saved: SourcedSettings,
  draft: SettingsDraft,
): SourcedSettings | null {
  const next = { ...saved, cost_entry: draft.cost_entry ?? saved.cost_entry };
  for (const field of SETTINGS_FIELDS) {
    const text = draft[field.key];
    if (text === undefined) continue;
    const value = Number(text.trim().replace(',', '.'));
    if (text.trim() === '' || !(value >= field.min && value <= field.max)) return null;
    if (field.integer && !Number.isInteger(value)) return null;
    next[field.key] = value;
  }
  return next;
}
