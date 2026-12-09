/**
 * Leitura dos dois diagnósticos de infra ligados em /admin/infra-ops:
 *
 *   - `fn_dev_index_usage_report(_top, _only_review)` -> uso de índices (pg_stat_user_indexes)
 *   - `fn_dev_ingestion_health()` -> último run de ingestão por fornecedor/feed
 *
 * Ambas são RPCs dev-gated (migration 20261209210001). Módulo puro (sem React nem Supabase)
 * para ser testável direto; reaproveita `InfraStatus` de infra-telemetry.
 */
import type { InfraStatus } from '@/lib/ops/infra-telemetry';

export interface IndexUsageRow {
  tabela: string;
  indice: string;
  tamanho: string;
  scans: number;
  tipo: string;
  recomendacao: string;
}

export interface IngestionFeedRow {
  supplier_code: string;
  feed: string;
  ultimo_status: string | null;
  ultimo_run: string | null;
  idade_horas: number | null;
  fetched: number;
  upserted: number;
  errors: number;
}

export interface IngestionHealth {
  checked_at: string | null;
  corridas_24h: number;
  falhas_24h: number;
  por_fornecedor_feed: IngestionFeedRow[];
}

/** Idade do último run: verde < 24h, amarelo < 72h, vermelho acima; sem dado = unknown. */
export const INGESTION_WARN_HOURS = 24;
export const INGESTION_CRITICAL_HOURS = 72;

export function ingestionAgeStatus(idadeHoras: number | null | undefined): InfraStatus {
  if (idadeHoras === null || idadeHoras === undefined || !Number.isFinite(idadeHoras))
    return 'unknown';
  if (idadeHoras >= INGESTION_CRITICAL_HOURS) return 'critical';
  if (idadeHoras >= INGESTION_WARN_HOURS) return 'warn';
  return 'ok';
}

/** Status do último run: falha explícita é crítica, com erros parciais é atenção. */
export function ingestionRunStatus(status: string | null | undefined): InfraStatus {
  if (!status) return 'unknown';
  if (status === 'ok') return 'ok';
  if (status === 'failed' || status === 'aborted_rate_limit') return 'critical';
  return 'warn';
}

const RANK: Record<InfraStatus, number> = { unknown: 0, ok: 1, warn: 2, critical: 3 };

/** Pior estado entre idade e status do último run. */
export function ingestionFeedStatus(row: IngestionFeedRow): InfraStatus {
  const age = ingestionAgeStatus(row.idade_horas);
  const run = ingestionRunStatus(row.ultimo_status);
  return RANK[age] >= RANK[run] ? age : run;
}

/** Idade em texto curto: horas até 48h, depois dias. */
export function formatAgeHours(idadeHoras: number | null | undefined): string {
  if (idadeHoras === null || idadeHoras === undefined || !Number.isFinite(idadeHoras)) return '—';
  if (idadeHoras < 48) return `${Math.round(idadeHoras)} h`;
  return `${Math.round(idadeHoras / 24)} d`;
}

/** Recomendação AVALIAR vira atenção; o resto é ok. */
export function indexRecommendationStatus(recomendacao: string | null | undefined): InfraStatus {
  if (!recomendacao) return 'unknown';
  return recomendacao.startsWith('AVALIAR') ? 'warn' : 'ok';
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

function toText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/** Normaliza as linhas da RPC de índices; descarta as sem nome de índice. */
export function parseIndexUsageReport(raw: unknown): IndexUsageRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).flatMap((row) => {
    const indice = toText(row.indice);
    if (!indice) return [];
    return [
      {
        tabela: toText(row.tabela) ?? '—',
        indice,
        tamanho: toText(row.tamanho) ?? '—',
        scans: toNumber(row.scans) ?? 0,
        tipo: toText(row.tipo) ?? '—',
        recomendacao: toText(row.recomendacao) ?? '—',
      },
    ];
  });
}

/** Normaliza o jsonb de `fn_ingestion_health`; tolera chaves ausentes. */
export function parseIngestionHealth(raw: unknown): IngestionHealth {
  const payload = isRecord(raw) ? raw : {};
  const feeds = Array.isArray(payload.por_fornecedor_feed) ? payload.por_fornecedor_feed : [];
  return {
    checked_at: toText(payload.checked_at),
    corridas_24h: toNumber(payload.corridas_24h) ?? 0,
    falhas_24h: toNumber(payload.falhas_24h) ?? 0,
    por_fornecedor_feed: feeds.filter(isRecord).flatMap((row) => {
      const supplier = toText(row.supplier_code);
      const feed = toText(row.feed);
      if (!supplier || !feed) return [];
      return [
        {
          supplier_code: supplier,
          feed,
          ultimo_status: toText(row.ultimo_status),
          ultimo_run: toText(row.ultimo_run),
          idade_horas: toNumber(row.idade_horas),
          fetched: toNumber(row.fetched) ?? 0,
          upserted: toNumber(row.upserted) ?? 0,
          errors: toNumber(row.errors) ?? 0,
        },
      ];
    }),
  };
}
