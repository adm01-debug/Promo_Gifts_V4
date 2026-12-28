/**
 * Filtros por especificação do produto (capacidade, térmico e caderno): contagem,
 * endereço da página e chips num lugar só.
 */
import type { FilterState } from './types';

export type AttributeFilters = Pick<
  FilterState,
  | 'capacityMaxMl'
  | 'capacityMinMl'
  | 'isThermal'
  | 'notebookMinSheets'
  | 'notebookPaperColors'
  | 'notebookPaperWeights'
  | 'notebookRulings'
>;

export interface AttributeChip {
  key: keyof AttributeFilters;
  label: string;
  value: string;
}

const NUMBERS = ['capacityMinMl', 'capacityMaxMl', 'notebookMinSheets'] as const;
const LISTS = ['notebookRulings', 'notebookPaperWeights', 'notebookPaperColors'] as const;

export function describeAttributeFilters(filters: AttributeFilters): AttributeChip[] {
  const chips: AttributeChip[] = [];
  const add = (key: keyof AttributeFilters, label: string, value: string) =>
    chips.push({ key, label, value });
  if (filters.capacityMinMl)
    add('capacityMinMl', 'Capacidade', `a partir de ${filters.capacityMinMl} ml`);
  if (filters.capacityMaxMl) add('capacityMaxMl', 'Capacidade', `até ${filters.capacityMaxMl} ml`);
  if (filters.isThermal) add('isThermal', 'Térmico', 'Sim');
  if (filters.notebookMinSheets) {
    add('notebookMinSheets', 'Folhas', `a partir de ${filters.notebookMinSheets}`);
  }
  if (filters.notebookRulings?.length) {
    add('notebookRulings', 'Pauta', filters.notebookRulings.join(', '));
  }
  if (filters.notebookPaperWeights?.length) {
    add('notebookPaperWeights', 'Papel', `${filters.notebookPaperWeights.join(', ')} g/m²`);
  }
  if (filters.notebookPaperColors?.length) {
    add('notebookPaperColors', 'Cor do papel', filters.notebookPaperColors.join(', '));
  }
  return chips;
}

export function countAttributeFilters(filters: AttributeFilters): number {
  return describeAttributeFilters(filters).length;
}

export function writeAttributeParams(filters: AttributeFilters, params: URLSearchParams): void {
  for (const key of NUMBERS) if (filters[key]) params.set(key, String(filters[key]));
  for (const key of LISTS) {
    const list = filters[key];
    if (list?.length) params.set(key, list.join('|'));
  }
  if (filters.isThermal) params.set('isThermal', '1');
}

export function readAttributeParams(get: (key: string) => string | null): AttributeFilters {
  const out: AttributeFilters = {};
  for (const key of NUMBERS) {
    const value = Number(get(key));
    if (Number.isFinite(value) && value > 0) out[key] = value;
  }
  for (const key of LISTS) {
    const value = get(key);
    if (value) out[key] = value.split('|').filter(Boolean);
  }
  if (get('isThermal') === '1') out.isThermal = true;
  return out;
}
