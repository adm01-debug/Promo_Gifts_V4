/**
 * ci-vitality - calculo puro do veredito de vitalidade da CI (GitHub Actions).
 *
 * Existe porque nenhuma guarda dentro do Actions consegue avisar quando o proprio
 * Actions esta quebrado (ver docs/postmortems/POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md).
 * A edge `ci-vitality-monitor` busca os runs na API publica do GitHub, chama
 * `computeCiVitality` e grava o resultado; este modulo nao faz rede.
 *
 * Entradas:
 *   - runs:        os N runs mais recentes (qualquer status).
 *   - successRuns: os N runs concluidos com conclusao "success" (mais recentes primeiro).
 *   - now:         instante da verificacao (injetado para teste).
 */

export interface CiRun {
  name: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
}

export interface CiVitalityThresholds {
  /** Horas que um run pode ficar em fila (queued/pending) antes de "fila travada". */
  maxHorasNaFila: number;
  /** Horas sem nenhuma conclusao "success" antes de "sem sucesso". */
  maxHorasSemSucesso: number;
  /** Quantidade de runs `startup_failure` na janela que caracteriza a morte total do Actions. */
  minStartupFailure: number;
}

export const DEFAULT_THRESHOLDS: CiVitalityThresholds = {
  maxHorasNaFila: 2,
  maxHorasSemSucesso: 6,
  minStartupFailure: 5,
};

export type CiVerdict = 'ok' | 'fila_travada' | 'startup_failure' | 'sem_sucesso' | 'api_indisponivel';

export interface StaleWorkflow {
  workflow: string;
  horas_sem_sucesso: number | null;
}

export interface CiVitalityResult {
  verdict: CiVerdict;
  reason: string;
  runs_total: number;
  runs_em_fila: number;
  runs_fila_antiga: number;
  runs_startup_failure: number;
  horas_sem_sucesso: number | null;
  workflows_sem_sucesso: StaleWorkflow[];
  detalhe: Record<string, unknown>;
}

const MAX_STALE_WORKFLOWS = 12;
const JANELA_ATIVIDADE_HORAS = 24;

function horasDesde(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.round(((now.getTime() - t) / 3_600_000) * 100) / 100;
}

function arredondar(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Ultima conclusao "success" por workflow, em horas atras.
 * `successRuns` vem ordenado do mais recente para o mais antigo, entao o primeiro
 * registro de cada nome e o mais recente.
 */
function ultimoSucessoPorWorkflow(successRuns: CiRun[], now: Date): Map<string, number | null> {
  const mapa = new Map<string, number | null>();
  for (const run of successRuns) {
    if (mapa.has(run.name)) continue;
    mapa.set(run.name, horasDesde(run.updated_at || run.created_at, now));
  }
  return mapa;
}

export function computeCiVitality(
  input: { runs: CiRun[]; successRuns: CiRun[]; now: Date },
  thresholds: Partial<CiVitalityThresholds> = {},
): CiVitalityResult {
  const t: CiVitalityThresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const { runs, successRuns, now } = input;

  const emFila = runs.filter((r) => r.status === 'queued' || r.status === 'pending');
  const filaAntiga = emFila.filter((r) => {
    const horas = horasDesde(r.created_at, now);
    return horas !== null && horas > t.maxHorasNaFila;
  });
  const startupFailures = runs.filter((r) => r.conclusion === 'startup_failure');

  const ultimoSucesso = successRuns.length > 0 ? horasDesde(successRuns[0].updated_at || successRuns[0].created_at, now) : null;

  // Workflows que estao sendo disparados na janela e nao tem success registrado.
  const sucessosPorWorkflow = ultimoSucessoPorWorkflow(successRuns, now);
  const ativos = new Set<string>();
  for (const run of runs) {
    const horas = horasDesde(run.created_at, now);
    if (horas !== null && horas <= JANELA_ATIVIDADE_HORAS) ativos.add(run.name);
  }
  const workflowsSemSucesso: StaleWorkflow[] = [];
  for (const workflow of ativos) {
    const horas = sucessosPorWorkflow.get(workflow) ?? null;
    if (horas === null || horas > t.maxHorasSemSucesso) {
      workflowsSemSucesso.push({ workflow, horas_sem_sucesso: horas });
    }
  }
  workflowsSemSucesso.sort((a, b) => (b.horas_sem_sucesso ?? 1e9) - (a.horas_sem_sucesso ?? 1e9));

  const base = {
    runs_total: runs.length,
    runs_em_fila: emFila.length,
    runs_fila_antiga: filaAntiga.length,
    runs_startup_failure: startupFailures.length,
    horas_sem_sucesso: ultimoSucesso,
    workflows_sem_sucesso: workflowsSemSucesso.slice(0, MAX_STALE_WORKFLOWS),
    detalhe: {
      max_horas_na_fila: t.maxHorasNaFila,
      max_horas_sem_sucesso: t.maxHorasSemSucesso,
      min_startup_failure: t.minStartupFailure,
      workflows_sem_sucesso_total: workflowsSemSucesso.length,
      fila_mais_antiga_horas: emFila.length > 0
        ? arredondar(Math.max(...emFila.map((r) => horasDesde(r.created_at, now) ?? 0)))
        : 0,
    } as Record<string, unknown>,
  };

  if (filaAntiga.length > 0) {
    const maisAntiga = base.detalhe.fila_mais_antiga_horas as number;
    return {
      ...base,
      verdict: 'fila_travada',
      reason: `${filaAntiga.length} run(s) em fila ha mais de ${t.maxHorasNaFila}h (mais antigo: ${maisAntiga}h) - sem runner pegando o job`,
    };
  }

  if (startupFailures.length >= t.minStartupFailure) {
    return {
      ...base,
      verdict: 'startup_failure',
      reason: `${startupFailures.length} run(s) morreram em startup_failure (limite ${t.minStartupFailure}) - workflow invalido`,
    };
  }

  if (ultimoSucesso === null) {
    return {
      ...base,
      verdict: 'sem_sucesso',
      reason: `nenhum run com conclusao success na janela consultada (runs_total=${runs.length})`,
    };
  }

  if (ultimoSucesso > t.maxHorasSemSucesso) {
    return {
      ...base,
      verdict: 'sem_sucesso',
      reason: `ultima conclusao success foi ha ${ultimoSucesso}h (limite ${t.maxHorasSemSucesso}h)`,
    };
  }

  return {
    ...base,
    verdict: 'ok',
    reason: `ultima conclusao success ha ${ultimoSucesso}h (limite ${t.maxHorasSemSucesso}h)`,
  };
}
