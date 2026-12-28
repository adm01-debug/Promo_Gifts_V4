import type { NoveltyStatsDisplay, NoveltyWithDetails } from './useNovelties.helpers';

/**
 * Contagens a partir da lista já carregada e sem repetidos, para os cartões do
 * topo baterem com a grade. Sem lista, valem as contagens do servidor.
 */
export function statsFromList(
  list: NoveltyWithDetails[] | undefined,
  totalProducts: number,
  now: Date = new Date(),
): Partial<NoveltyStatsDisplay> {
  if (!list?.length) return {};
  const arrivedSince = (daysBack: number) => {
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack);
    return list.filter((n) => Date.parse(n.detected_at) >= start).length;
  };
  return {
    totalNovelties: list.length,
    activeNovelties: list.length,
    expiringSoon: list.filter((n) => n.days_remaining <= 7).length,
    noveltyRate: totalProducts > 0 ? Math.round((list.length / totalProducts) * 100) : 0,
    arrivedToday: arrivedSince(0),
    arrivedThisWeek: arrivedSince(6),
    arrivedLast15Days: arrivedSince(14),
  };
}
