/**
 * Regras puras dos cartões de observabilidade do pipeline em /admin/status:
 * bugs conhecidos (pipeline_known_issues) e histórico do health check (pipeline_health_log).
 */

export interface PipelineKnownIssue {
  id: string;
  bug_id: string;
  severity: string;
  status: string;
  layer: string;
  table_affected: string | null;
  column_affected: string | null;
  title: string;
  description: string;
  root_cause: string | null;
  fix_instructions: string | null;
  detected_at: string;
  fixed_at: string | null;
  supplier_name: string | null;
}

export interface PipelineHealthCheck {
  check: string;
  status: string;
  value?: number | null;
  target?: number | null;
}

export interface PipelineHealthRun {
  checked_at: string;
  critical_count: number;
  warning_count: number;
  ok_count: number;
  results: PipelineHealthCheck[];
}

export const ALL = 'all';

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object';
}

/** Guarda de runtime do jsonb devolvido pela RPC de bugs conhecidos. */
export function isPipelineKnownIssue(v: unknown): v is PipelineKnownIssue {
  return isRecord(v) && typeof v.id === 'string' && typeof v.bug_id === 'string';
}

function isPipelineHealthCheck(v: unknown): v is PipelineHealthCheck {
  return isRecord(v) && typeof v.check === 'string' && typeof v.status === 'string';
}

export function filterKnownIssues(
  issues: readonly PipelineKnownIssue[],
  status: string,
  severity: string,
): PipelineKnownIssue[] {
  return issues.filter(
    (i) => (status === ALL || i.status === status) && (severity === ALL || i.severity === severity),
  );
}

export function countOpenBySeverity(issues: readonly PipelineKnownIssue[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of issues) {
    if (i.status !== 'open') continue;
    out[i.severity] = (out[i.severity] ?? 0) + 1;
  }
  return out;
}

/** Normaliza o jsonb do banco: ignora linhas sem data e garante `results` como lista. */
export function normalizeHealthRuns(raw: unknown): PipelineHealthRun[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (r): r is Record<string, unknown> =>
        !!r && typeof r === 'object' && !!(r as { checked_at?: unknown }).checked_at,
    )
    .map((r) => ({
      checked_at: String(r.checked_at),
      critical_count: Number(r.critical_count ?? 0),
      warning_count: Number(r.warning_count ?? 0),
      ok_count: Number(r.ok_count ?? 0),
      results: Array.isArray(r.results) ? r.results.filter(isPipelineHealthCheck) : [],
    }));
}

/** Execuções das últimas `hours` horas (contadas a partir da mais recente), em ordem cronológica. */
export function timelineLastHours(
  runs: readonly PipelineHealthRun[],
  hours = 48,
): PipelineHealthRun[] {
  if (runs.length === 0) return [];
  const sorted = [...runs].sort((a, b) => a.checked_at.localeCompare(b.checked_at));
  const newest = new Date(sorted[sorted.length - 1]?.checked_at ?? 0).getTime();
  const from = newest - hours * 3_600_000;
  return sorted.filter((r) => new Date(r.checked_at).getTime() >= from);
}

/** Checks da execução mais recente que não estão OK (CRITICAL antes de WARNING). */
export function failingChecksOfLatest(runs: readonly PipelineHealthRun[]): PipelineHealthCheck[] {
  const latest = [...runs].sort((a, b) => b.checked_at.localeCompare(a.checked_at))[0];
  if (!latest) return [];
  const rank = (s: string) => (s === 'CRITICAL' ? 0 : s === 'WARNING' ? 1 : 2);
  return latest.results
    .filter((c) => c.status === 'CRITICAL' || c.status === 'WARNING')
    .sort((a, b) => rank(a.status) - rank(b.status) || a.check.localeCompare(b.check));
}
