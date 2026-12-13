/**
 * ci-vitality — tipos e normalização do monitor de vitalidade da CI.
 *
 * Fonte: RPC `fn_dev_ci_vitality` (migration 20261224170000), alimentada pelo cron
 * `ci-vitality-monitor` que roda a edge de mesmo nome de hora em hora. O monitor
 * existe porque nenhuma guarda dentro do GitHub Actions consegue avisar quando o
 * próprio Actions está fora do ar (postmortem de 2026-12-02).
 */

export type CiVerdict = 'api_indisponivel' | 'fila_travada' | 'ok' | 'sem_sucesso' | 'startup_failure';

export const CI_VERDICTS: readonly CiVerdict[] = [
  'ok',
  'fila_travada',
  'startup_failure',
  'sem_sucesso',
  'api_indisponivel',
];

export function isCiVerdict(value: unknown): value is CiVerdict {
  return typeof value === 'string' && CI_VERDICTS.some((verdict) => verdict === value);
}

export const CI_VERDICT_LABEL: Record<CiVerdict, string> = {
  ok: 'CI saudável',
  fila_travada: 'Fila travada',
  startup_failure: 'Workflow quebrado',
  sem_sucesso: 'Sem sucesso recente',
  api_indisponivel: 'API do GitHub indisponível',
};

export interface StaleWorkflow {
  workflow: string;
  horas_sem_sucesso: number | null;
}

export interface CiVitalitySnapshot {
  id: string;
  checked_at: string;
  verdict: CiVerdict;
  reason: string;
  runs_total: number;
  runs_em_fila: number;
  runs_fila_antiga: number;
  runs_startup_failure: number;
  horas_sem_sucesso: number | null;
  workflows_sem_sucesso: StaleWorkflow[];
}

export interface CiVitalityAlert {
  id: string;
  verdict: CiVerdict;
  reason: string;
  aberto_em: string;
  resolvido_em: string | null;
}

export interface CiVitalityData {
  snapshots: CiVitalitySnapshot[];
  alerts: CiVitalityAlert[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function numero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function numeroOuNulo(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function texto(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function veredito(value: unknown): CiVerdict {
  return isCiVerdict(value) ? value : 'api_indisponivel';
}

function listaWorkflows(value: unknown): StaleWorkflow[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const r = asRecord(item);
    return { workflow: texto(r.workflow, '?'), horas_sem_sucesso: numeroOuNulo(r.horas_sem_sucesso) };
  });
}

function snapshotDe(value: unknown): CiVitalitySnapshot {
  const r = asRecord(value);
  return {
    id: texto(r.id),
    checked_at: texto(r.checked_at),
    verdict: veredito(r.verdict),
    reason: texto(r.reason),
    runs_total: numero(r.runs_total),
    runs_em_fila: numero(r.runs_em_fila),
    runs_fila_antiga: numero(r.runs_fila_antiga),
    runs_startup_failure: numero(r.runs_startup_failure),
    horas_sem_sucesso: numeroOuNulo(r.horas_sem_sucesso),
    workflows_sem_sucesso: listaWorkflows(r.workflows_sem_sucesso),
  };
}

function alertaDe(value: unknown): CiVitalityAlert {
  const r = asRecord(value);
  return {
    id: texto(r.id),
    verdict: veredito(r.verdict),
    reason: texto(r.reason),
    aberto_em: texto(r.aberto_em),
    resolvido_em: typeof r.resolvido_em === 'string' ? r.resolvido_em : null,
  };
}

/**
 * Aceita o jsonb cru da RPC (ou `null` quando ainda não há linha) e devolve
 * sempre listas: a tela nunca precisa checar `Array.isArray`.
 */
export function normalizeCiVitality(raw: unknown): CiVitalityData {
  const r = asRecord(raw);
  const snapshots = Array.isArray(r.snapshots) ? r.snapshots.map(snapshotDe) : [];
  const alerts = Array.isArray(r.alerts)
    ? r.alerts.map(alertaDe).filter((a) => a.resolvido_em === null)
    : [];
  return {
    snapshots: snapshots.sort((a, b) => (a.checked_at < b.checked_at ? 1 : -1)),
    alerts,
  };
}
