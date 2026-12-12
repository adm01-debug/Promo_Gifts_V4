/** Agregações puras de `ai_routing_decisions` (auditoria do roteador de IA). */
export interface RoutingAttempt {
  modelId: string | null;
  providerSlug: string | null;
  status: string;
  errorKind: string | null;
  latencyMs: number | null;
}

export interface RoutingDecision {
  id: string;
  createdAt: string;
  functionName: string;
  outcome: string;
  totalAttempts: number;
  totalDurationMs: number;
  finalModelId: string | null;
  attempts: RoutingAttempt[];
}

export interface RoutingRow {
  id: string;
  created_at: string;
  function_name: string;
  outcome: string;
  total_attempts: number;
  total_duration_ms: number;
  final_model_id: string | null;
  attempted_models: string[] | null;
  attempted_outcomes: unknown;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

export function parseRoutingDecision(row: RoutingRow): RoutingDecision {
  const raw = Array.isArray(row.attempted_outcomes) ? row.attempted_outcomes : [];
  const attempts: RoutingAttempt[] = raw
    .filter((a): a is Record<string, unknown> => typeof a === 'object' && a !== null)
    .map((a, i) => ({
      modelId: str(a.model_id) ?? row.attempted_models?.[i] ?? null,
      providerSlug: str(a.provider_slug),
      status: str(a.status) ?? 'unknown',
      errorKind: str(a.error_kind),
      latencyMs: numOrNull(a.latency_ms),
    }));
  return {
    id: row.id,
    createdAt: row.created_at,
    functionName: row.function_name,
    outcome: row.outcome,
    totalAttempts: row.total_attempts,
    totalDurationMs: row.total_duration_ms,
    finalModelId: row.final_model_id,
    attempts,
  };
}

export interface RoutingSummary {
  total: number;
  /** Percentual (0-100) por outcome; outcome ausente = sem chave. */
  pct: Record<string, number>;
  avgDurationMs: number;
  byFunction: {
    functionName: string;
    total: number;
    fallbackUsed: number;
    fallbackRate: number;
    allFailed: number;
  }[];
}

export function summarizeRoutingDecisions(decisions: RoutingDecision[]): RoutingSummary {
  const total = decisions.length;
  const counts: Record<string, number> = {};
  let duration = 0;
  const fn = new Map<string, { total: number; fallback: number; failed: number }>();

  for (const d of decisions) {
    counts[d.outcome] = (counts[d.outcome] ?? 0) + 1;
    duration += d.totalDurationMs;
    const f = fn.get(d.functionName) ?? { total: 0, fallback: 0, failed: 0 };
    f.total += 1;
    if (d.outcome === 'fallback_used') f.fallback += 1;
    if (d.outcome === 'all_failed') f.failed += 1;
    fn.set(d.functionName, f);
  }

  const pct: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts)) pct[k] = total ? (v / total) * 100 : 0;

  return {
    total,
    pct,
    avgDurationMs: total ? duration / total : 0,
    byFunction: [...fn.entries()]
      .map(([functionName, f]) => ({
        functionName,
        total: f.total,
        fallbackUsed: f.fallback,
        fallbackRate: (f.fallback / f.total) * 100,
        allFailed: f.failed,
      }))
      .sort((a, b) => b.total - a.total),
  };
}
