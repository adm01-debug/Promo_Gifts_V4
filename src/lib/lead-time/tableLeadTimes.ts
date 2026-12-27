/** Prazo por técnica de gravação, lido das faixas da tabela de preço. */

export interface LeadTimeBandRow {
  id: string;
  tableId: string;
  minQuantity: number;
  maxQuantity: number | null;
  days: number | null;
}

export interface LeadTimeRange {
  minQuantity: number;
  maxQuantity: number | null;
  /** Linhas da mesma faixa de quantidade (uma por tamanho, quando há). */
  ids: string[];
  /** O maior prazo da faixa, como o cálculo faz; `null` sem prazo cadastrado. */
  days: number | null;
  /** Os tamanhos têm prazos diferentes (ou só parte deles tem). */
  mixed: boolean;
}

export function groupLeadTimeRanges(rows: readonly LeadTimeBandRow[]): LeadTimeRange[] {
  const groups = new Map<string, LeadTimeBandRow[]>();
  for (const row of rows) {
    const key = `${row.minQuantity}-${row.maxQuantity ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()]
    .flatMap((group) => {
      const [first] = group;
      if (!first) return [];
      const days = group.flatMap((row) => (row.days === null ? [] : [row.days]));
      return [
        {
          minQuantity: first.minQuantity,
          maxQuantity: first.maxQuantity,
          ids: group.map((row) => row.id),
          days: days.length ? Math.max(...days) : null,
          mixed: new Set(group.map((row) => row.days)).size > 1,
        },
      ];
    })
    .sort((a, b) => a.minQuantity - b.minQuantity);
}

export const NO_LEAD_TIME = 'sem prazo cadastrado';

export function summarizeLeadTime(ranges: readonly LeadTimeRange[]): string {
  const days = ranges.flatMap((range) => (range.days === null ? [] : [range.days]));
  if (days.length === 0) return NO_LEAD_TIME;
  const min = Math.min(...days);
  const max = Math.max(...days);
  const span = min === max ? `${min}` : `${min} a ${max}`;
  const unit = max === 1 ? 'dia útil' : 'dias úteis';
  const gaps = days.length < ranges.length ? ' (há faixas sem prazo)' : '';
  return `${span} ${unit}${gaps}`;
}

/** Vazio = sem prazo (`null`); fora de 1 a 365 dias inteiros = `undefined`. */
export function parseLeadTimeInput(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 1 && value <= 365 ? value : undefined;
}
