/**
 * Regras puras dos painéis de saúde de mídia do catálogo (/admin/status).
 *
 * As RPCs `check_image_quality_report` e `check_video_health` devolvem o status como texto
 * livre com emoji ('✅ OK', '⚠️ ATENÇÃO', '❌ PROBLEMA', '📊 INFO'). O front NÃO parseia o texto
 * por palavra: classifica só pelo emoji inicial e mostra o texto do banco como está.
 */

export type HealthLevel = 'info' | 'ok' | 'problem' | 'warning';

export interface ImageQualityRow {
  check_name: string;
  status: string;
  details: string;
}

export interface VideoHealthRow {
  categoria: string;
  metrica: string;
  valor: string;
  status: string;
}

export interface VideoHealthGroup {
  categoria: string;
  rows: VideoHealthRow[];
  /** Pior nível entre as métricas do grupo (problem > warning > ok/info). */
  worst: HealthLevel;
}

export function classifyHealthStatus(status: string | null | undefined): HealthLevel {
  const s = (status ?? '').trim();
  if (s.startsWith('❌')) return 'problem';
  if (s.startsWith('⚠')) return 'warning';
  if (s.startsWith('✅')) return 'ok';
  return 'info';
}

const LEVEL_WEIGHT: Record<HealthLevel, number> = { info: 0, ok: 0, warning: 1, problem: 2 };

/** Ordem de exibição das categorias conhecidas; as demais vêm depois, em ordem alfabética. */
const CATEGORY_ORDER = ['GERAL', 'CLOUDFLARE', 'COBERTURA', 'QUALIDADE', 'CONFIG'];

export function groupVideoHealth(rows: readonly VideoHealthRow[]): VideoHealthGroup[] {
  const byCategory = new Map<string, VideoHealthRow[]>();
  for (const row of rows) {
    const list = byCategory.get(row.categoria) ?? [];
    list.push(row);
    byCategory.set(row.categoria, list);
  }

  const rank = (c: string) => {
    const i = CATEGORY_ORDER.indexOf(c);
    return i === -1 ? CATEGORY_ORDER.length : i;
  };

  return [...byCategory.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([categoria, list]) => ({
      categoria,
      rows: list,
      worst: list.reduce<HealthLevel>((acc, r) => {
        const level = classifyHealthStatus(r.status);
        return LEVEL_WEIGHT[level] > LEVEL_WEIGHT[acc] ? level : acc;
      }, 'info'),
    }));
}

export interface CoverageLogRow {
  ran_at: string;
  critico_count: number;
  sem_normalizacao_count: number;
}

export interface CoverageDailyPoint {
  /** Dia no formato AAAA-MM-DD (UTC). */
  day: string;
  critico: number;
  semNormalizacao: number;
}

/** Último valor de cada dia (a coleta é horária; o fim do dia representa o dia). */
export function dailyLastValue(rows: readonly CoverageLogRow[]): CoverageDailyPoint[] {
  const lastOfDay = new Map<string, CoverageLogRow>();
  for (const row of [...rows].sort((a, b) => a.ran_at.localeCompare(b.ran_at))) {
    lastOfDay.set(row.ran_at.slice(0, 10), row);
  }
  return [...lastOfDay.entries()].map(([day, r]) => ({
    day,
    critico: r.critico_count,
    semNormalizacao: r.sem_normalizacao_count,
  }));
}

export interface CoverageVariation {
  /** Valor mais recente menos o valor de ~N dias atrás (negativo = buraco fechando). */
  delta: number;
  current: number;
  previous: number;
}

/** Variação do último ponto contra o ponto de `daysAgo` dias antes (ou o mais antigo disponível). */
export function variationVsDaysAgo(
  points: readonly CoverageDailyPoint[],
  key: 'critico' | 'semNormalizacao',
  daysAgo = 7,
): CoverageVariation | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  let ref = points[0];
  if (!last || !ref) return null;
  const target = new Date(`${last.day}T00:00:00Z`).getTime() - daysAgo * 86_400_000;
  for (const p of points) {
    if (new Date(`${p.day}T00:00:00Z`).getTime() <= target) ref = p;
  }
  if (ref === last) return null;
  return { delta: last[key] - ref[key], current: last[key], previous: ref[key] };
}
