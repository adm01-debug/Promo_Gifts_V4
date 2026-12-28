import { nextMovableOccurrence } from './movableDates';

const DAY_MS = 86_400_000;

/** Completa `days_until` das datas móveis, que o banco devolve sem contagem. */
export function withMovableDates<T extends { slug: string; days_until: number | null }>(
  dates: T[],
  today: Date = new Date(),
): T[] {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return dates.map((date) => {
    if (date.days_until !== null) return date;
    const next = nextMovableOccurrence(date.slug, base);
    return next
      ? { ...date, days_until: Math.round((next.getTime() - base.getTime()) / DAY_MS) }
      : date;
  });
}
