/**
 * Previsão de capacidade do banco (RPC `fn_capacity_forecast`).
 *
 * A função devolve, por métrica (products, product_variants, product_images, stock_snapshots e
 * database_size_mb): valor atual, crescimento por dia, valor projetado em N dias e um texto de
 * status com emoji ('✅ OK', '⚠️ Considere particionamento', '💡 Purge 14d já ativo via cron',
 * '💾 5671 MB'). Este módulo é puro: normaliza o payload e classifica o status.
 */

export const CAPACITY_DAYS_AHEAD = 90;

export type CapacityLevel = 'info' | 'ok' | 'warn';

export interface CapacityRow {
  metric: string;
  current_value: number;
  growth_per_day: number;
  projected_value: number;
  projection_date: string | null;
  status: string;
}

/** Nome legível de cada métrica; as desconhecidas aparecem pelo nome técnico. */
const METRIC_LABEL: Record<string, string> = {
  products: 'Produtos',
  product_variants: 'Variações de produto',
  product_images: 'Imagens de produto',
  stock_snapshots: 'Fotos de estoque',
  database_size_mb: 'Tamanho do banco (MB)',
};

export function capacityMetricLabel(metric: string): string {
  return METRIC_LABEL[metric] ?? metric;
}

/** Linha de tamanho do banco: sem projeção (a função devolve 0), só o valor atual. */
export function isDatabaseSizeRow(row: CapacityRow): boolean {
  return row.metric === 'database_size_mb';
}

/** Alerta (⚠️) pede atenção; 💡/💾 são informativos; o resto é ok. */
export function capacityLevel(status: string): CapacityLevel {
  if (status.includes('⚠')) return 'warn';
  if (status.includes('💡') || status.includes('💾')) return 'info';
  return 'ok';
}

/** Texto do status sem o emoji inicial (a cor do selo já carrega o nível). */
export function capacityStatusText(status: string): string {
  return status.replace(/^[^\p{L}\p{N}]+/u, '').trim() || status;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** numeric/bigint chegam como número ou string; linhas sem `metric` ou valor atual são descartadas. */
export function parseCapacityForecast(raw: unknown): CapacityRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: CapacityRow[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const record = item;
    const current = toNumber(record.current_value);
    if (typeof record.metric !== 'string' || current === null) continue;
    rows.push({
      metric: record.metric,
      current_value: current,
      growth_per_day: toNumber(record.growth_per_day) ?? 0,
      projected_value: toNumber(record.projected_value) ?? 0,
      projection_date: typeof record.projection_date === 'string' ? record.projection_date : null,
      status: typeof record.status === 'string' ? record.status : '',
    });
  }
  return rows;
}

/** Crescimento por dia com 1 casa decimal e sinal explícito. */
export function formatGrowthPerDay(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  const formatted = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(
    Math.abs(value),
  );
  return `${value > 0 ? '+' : '-'}${formatted}`;
}
