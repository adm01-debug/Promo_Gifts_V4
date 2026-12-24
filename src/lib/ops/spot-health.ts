/**
 * Nota diária de saúde do catálogo Spot (tabela spot_health_log, gravada pelo cron
 * spot-health-check-daily via fn_spot_health_check). Módulo puro, testável direto.
 */

export interface SpotHealthRow {
  check_at: string;
  health_score_pct: number | null;
  notes: string | null;
  missing_cf_id: number | null;
  downloading_stuck: number | null;
  error_videos: number | null;
  active_products: number | null;
  products_with_main: number | null;
}

export type SpotHealthLevel = 'bad' | 'good' | 'unknown' | 'warn';

/** Verde >= 95, amarelo >= 80, vermelho abaixo. */
export const SPOT_GOOD_PCT = 95;
export const SPOT_WARN_PCT = 80;

export function spotHealthLevel(score: number | null | undefined): SpotHealthLevel {
  if (score === null || score === undefined || !Number.isFinite(score)) return 'unknown';
  if (score >= SPOT_GOOD_PCT) return 'good';
  if (score >= SPOT_WARN_PCT) return 'warn';
  return 'bad';
}

/**
 * Séries em ordem cronológica (mais antiga primeiro) a partir da lista que a query traz
 * (mais recente primeiro). Linhas sem nota são descartadas do gráfico.
 */
export function spotScoreSeries(rowsNewestFirst: SpotHealthRow[]): number[] {
  return [...rowsNewestFirst]
    .reverse()
    .map((row) => row.health_score_pct)
    .filter((score): score is number => typeof score === 'number' && Number.isFinite(score));
}
