/**
 * Quedas e histórico da cobertura de enriquecimento do pipeline Medallion.
 *
 * Fonte: RPC dev-gated `fn_dev_medallion_health` (migration 20261209080001), chaves
 *   - `regressions`: fn_check_coverage_regression() — queda > 2 pontos da cobertura de hoje
 *     contra o máximo dos últimos 7 dias, por fornecedor/camada/métrica;
 *   - `history`: média diária da cobertura por camada (30 dias), de medallion_coverage_snapshots.
 *
 * Módulo puro (sem React/Supabase) para ser testável direto.
 */

/** Queda (em pontos percentuais) a partir da qual o alerta fica vermelho. */
export const REGRESSION_CRITICAL_PP = 5;

export interface CoverageRegressionRow {
  fornecedor: string;
  camada: string;
  metrica: string;
  maximo_7d: number | null;
  atual: number | null;
  queda_pp: number;
}

export interface CoverageHistoryPoint {
  dia: string;
  camada: string;
  cobertura_media: number;
}

export type RegressionSeverity = 'critical' | 'warn';

/** Vermelho acima de 5 pontos de queda; amarelo entre 2 e 5 (a função só devolve > 2). */
export function regressionSeverity(quedaPp: number): RegressionSeverity {
  return quedaPp > REGRESSION_CRITICAL_PP ? 'critical' : 'warn';
}

/** Selo do bloco: verde sem quedas, vermelho se alguma passa de 5 pontos, senão amarelo. */
export function regressionsOverall(rows: CoverageRegressionRow[]): RegressionSeverity | 'ok' {
  if (rows.length === 0) return 'ok';
  return rows.some((row) => regressionSeverity(row.queda_pp) === 'critical') ? 'critical' : 'warn';
}

export interface CoverageTrend {
  camadas: string[];
  /** Uma linha por dia, com uma chave por camada (média da cobertura em %). */
  points: Array<Record<string, number | string>>;
}

/** Pivota o histórico (dia × camada) em linhas por dia, ordenadas, para o gráfico de linhas. */
export function buildCoverageTrend(history: CoverageHistoryPoint[]): CoverageTrend {
  const camadas = Array.from(new Set(history.map((point) => point.camada))).sort();
  const byDay = new Map<string, Record<string, number | string>>();
  for (const point of history) {
    const row = byDay.get(point.dia) ?? { dia: point.dia };
    row[point.camada] = point.cobertura_media;
    byDay.set(point.dia, row);
  }
  const points = Array.from(byDay.values()).sort((a, b) =>
    String(a.dia).localeCompare(String(b.dia)),
  );
  return { camadas, points };
}

/** `2026-12-09` -> `09/12` (data de calendário, sem fuso). */
export function formatTrendDay(dia: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dia);
  return match ? `${match[3]}/${match[2]}` : dia;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** numeric do Postgres pode chegar como número ou string; linhas sem queda válida são descartadas. */
export function parseCoverageRegressions(raw: unknown): CoverageRegressionRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: CoverageRegressionRow[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const queda = toNumber(item.queda_pp);
    if (queda === null) continue;
    rows.push({
      fornecedor: typeof item.fornecedor === 'string' ? item.fornecedor : '—',
      camada: typeof item.camada === 'string' ? item.camada : '—',
      metrica: typeof item.metrica === 'string' ? item.metrica : '—',
      maximo_7d: toNumber(item.maximo_7d),
      atual: toNumber(item.atual),
      queda_pp: queda,
    });
  }
  return rows;
}

export function parseCoverageHistory(raw: unknown): CoverageHistoryPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: CoverageHistoryPoint[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const media = toNumber(item.cobertura_media);
    if (typeof item.dia !== 'string' || typeof item.camada !== 'string' || media === null) continue;
    points.push({ dia: item.dia, camada: item.camada, cobertura_media: media });
  }
  return points;
}
