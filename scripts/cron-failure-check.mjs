#!/usr/bin/env node
/**
 * cron-failure-check.mjs
 *
 * Checagem somente-leitura de `cron.job_run_details`: avisa quando um job de
 * `pg_cron` do projeto canônico está falhando — ou parou de rodar.
 *
 * Por que existe: `spot-stock-fast-sync` (jobid 265) falha de hora em hora
 * desde 2026-12-01 e **ninguém é avisado**. Medido em 2026-12-02: 20 falhas e
 * 28 sucessos nas últimas 48h, última execução 02:40Z, `active = true`. Nada
 * no repositório lia `cron.job_run_details` — `grep -rl job_run_details
 * .github/workflows/` devolvia 0 arquivos; `prod-health.yml` não cobre cron.
 * Um cron de estoque falhando em silêncio é risco de vender produto sem
 * estoque, porque o vendedor continua vendo o número velho como se fosse de
 * hoje.
 *
 * Dois achados, independentes:
 *
 *   1. FALHANDO — o job tem falha na janela E a execução mais recente falhou.
 *      Exigir que a MAIS RECENTE tenha falhado evita alarme por falha
 *      transitória que já se recuperou. `failure_rate` separa o crônico
 *      (falha sempre) do intermitente.
 *
 *   2. PARADO — o job está `active` mas não registrou execução nenhuma em um
 *      múltiplo da própria periodicidade. É o modo de falha que `status`
 *      nenhum revela: o job não falha, ele simplesmente não acontece. A
 *      periodicidade é derivada do campo `schedule`; quando não dá para
 *      derivar (sintaxe que este script não cobre), o job é reportado como
 *      `schedule_nao_interpretada` e NÃO entra como achado — ausência de
 *      interpretação não é ausência de execução.
 *
 * Não escreve nada: só `SELECT` em `cron.job` e `cron.job_run_details`.
 * Mesmo contrato de graceful degradation dos outros checks deste repo
 * (`check-result-contract.mjs`): sem credencial → `static-pass`
 * (`inconclusive` com `--require-live`).
 *
 * Uso:
 *   node scripts/cron-failure-check.mjs [--out=/tmp/cron.json] [--window-hours=24]
 *        [--require-live] [--ignore=jobname1,jobname2]
 *
 * Exit codes: 0 (`passed`/`static-pass`), 1 (`failed` — >=1 job falhando ou
 *             parado), 2 (`inconclusive`/erro de config).
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHECK_RESULT_STATUS,
  concludeCheck,
  shouldRequireLive,
} from './check-result-contract.mjs';
import { hasLiveSupabaseConfig, querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const CHECK = 'cron-failure';
const DEFAULT_WINDOW_HOURS = 24;

/** Quantas vezes a periodicidade do job pode passar sem execução antes de virar achado. */
const MISSED_PERIODS_LIMIT = 3;
/** Piso: um job diário não é "parado" por 10 minutos de atraso. */
const MIN_SILENCE_MINUTES = 15;

function parseArgs(argv) {
  const get = (name) => {
    const hit = argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : undefined;
  };
  const windowRaw = Number(get('window-hours'));
  return {
    out: get('out'),
    windowHours:
      Number.isFinite(windowRaw) && windowRaw > 0 ? windowRaw : DEFAULT_WINDOW_HOURS,
    ignore: new Set(
      (get('ignore') ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  };
}

/**
 * Periodicidade, em minutos, de um `schedule` de pg_cron. Cobre o que o projeto
 * usa de fato: `asterisco/N * * * *` (a cada N minutos), `M * * * *` (horário), `M H * * *` (diário),
 * `M H * * D` (semanal) e os atalhos `@hourly`/`@daily`/`@weekly`. Qualquer
 * outra forma devolve null — e um job com periodicidade desconhecida nunca
 * entra como achado de "parado".
 */
export function schedulePeriodMinutes(schedule) {
  if (typeof schedule !== 'string') return null;
  const s = schedule.trim().toLowerCase();
  if (s === '@hourly') return 60;
  if (s === '@daily' || s === '@midnight') return 60 * 24;
  if (s === '@weekly') return 60 * 24 * 7;
  if (s === '@monthly' || s === '@yearly' || s === '@annually' || s === '@reboot') return null;

  const parts = s.split(/\s+/);
  if (parts.length !== 5) return null;
  const [min, hour, dom, mon, dow] = parts;

  // Só interpretamos quando dia-do-mês e mês são curinga: o resto é raro aqui e
  // chutar periodicidade geraria alarme falso.
  if (dom !== '*' || mon !== '*') return null;

  const everyN = /^\*\/(\d+)$/.exec(min);
  if (everyN && hour === '*' && dow === '*') {
    const n = Number(everyN[1]);
    return n > 0 && n <= 60 ? n : null;
  }
  const fixedMinute = /^\d{1,2}$/.test(min);
  if (!fixedMinute) return null;

  if (hour === '*' && dow === '*') return 60;

  const everyNHours = /^\*\/(\d+)$/.exec(hour);
  if (everyNHours && dow === '*') {
    const n = Number(everyNHours[1]);
    return n > 0 && n <= 24 ? n * 60 : null;
  }
  if (/^\d{1,2}$/.test(hour)) {
    if (dow === '*') return 60 * 24;
    if (/^\d$/.test(dow)) return 60 * 24 * 7;
    return null;
  }
  return null;
}

function buildQuery(windowHours) {
  // Uma consulta só: estado do job + agregado da janela + o status da execução
  // mais recente (que é o que decide "está falhando agora").
  return `
    with runs as (
      -- start_time > now() - interval ja descarta as linhas de start_time NULL
      -- (execucao em voo e o artefato 'server restarted'), que nao sao falha de
      -- job nenhuma.
      select jobid, status, start_time
      from cron.job_run_details
      where start_time > now() - interval '${windowHours} hours'
        and status in ('succeeded', 'failed')
    ),
    agg as (
      select jobid,
             count(*) filter (where status = 'failed')    as failed,
             count(*) filter (where status = 'succeeded') as succeeded,
             count(*)                                     as total
      from runs group by jobid
    ),
    -- ATENCAO (conferido ao vivo em 2026-12-02): cron.job_run_details guarda
    -- linhas com start_time NULL para execucao em voo (status 'connecting',
    -- 'starting', 'sending', 'running') e para o artefato 'failed' com
    -- return_message 'server restarted' que o pg_cron grava quando a instancia
    -- reinicia. Em Postgres, ORDER BY start_time DESC coloca NULL PRIMEIRO:
    -- sem o filtro abaixo, a "ultima execucao" de ~40 dos 84 jobs ativos saia
    -- como essas linhas fantasma — o job 265, que falha de hora em hora,
    -- aparecia com last_status='connecting' (achado 1 nao disparava) e 40 jobs
    -- saudaveis apareciam sem execucao nenhuma (achado 2 disparava em todos).
    -- Ultima execucao = ultima que de fato TERMINOU.
    last_run as (
      select distinct on (jobid) jobid, status, start_time, return_message
      from cron.job_run_details
      where start_time is not null
        and status in ('succeeded', 'failed')
      order by jobid, start_time desc
    )
    select j.jobid,
           j.jobname,
           j.schedule,
           j.active,
           coalesce(a.failed, 0)    as failed,
           coalesce(a.succeeded, 0) as succeeded,
           coalesce(a.total, 0)     as total,
           l.status                 as last_status,
           l.start_time             as last_start,
           left(coalesce(l.return_message, ''), 300) as last_message,
           case when l.start_time is null then null
                else floor(extract(epoch from (now() - l.start_time)) / 60)::int
           end as minutes_since_last
    from cron.job j
    left join agg a      on a.jobid = j.jobid
    left join last_run l on l.jobid = j.jobid
    order by coalesce(a.failed, 0) desc, j.jobid
  `;
}

function classify(rows, { ignore }) {
  const failing = [];
  const stalled = [];
  const unparsed = [];

  for (const row of rows) {
    if (!row.active) continue;
    if (ignore.has(row.jobname)) continue;

    const failed = Number(row.failed ?? 0);
    const total = Number(row.total ?? 0);

    // 1. FALHANDO: tem falha na janela E a execução mais recente falhou.
    if (failed > 0 && row.last_status === 'failed') {
      failing.push({
        jobid: row.jobid,
        jobname: row.jobname,
        schedule: row.schedule,
        failed,
        succeeded: Number(row.succeeded ?? 0),
        failure_rate: total > 0 ? Number((failed / total).toFixed(2)) : null,
        chronic: total > 0 && failed / total >= 0.5,
        last_start: row.last_start,
        last_message: row.last_message || null,
      });
      continue;
    }

    // 2. PARADO: active, periodicidade conhecida, silêncio longo demais.
    const period = schedulePeriodMinutes(row.schedule);
    if (period === null) {
      unparsed.push({ jobid: row.jobid, jobname: row.jobname, schedule: row.schedule });
      continue;
    }
    const silence = row.minutes_since_last;
    const limit = Math.max(period * MISSED_PERIODS_LIMIT, MIN_SILENCE_MINUTES);
    if (silence === null || silence === undefined) {
      // Job ativo que nunca registrou execução nenhuma.
      stalled.push({
        jobid: row.jobid,
        jobname: row.jobname,
        schedule: row.schedule,
        period_minutes: period,
        minutes_since_last: null,
        reason: 'nenhuma execucao registrada',
      });
    } else if (Number(silence) > limit) {
      stalled.push({
        jobid: row.jobid,
        jobname: row.jobname,
        schedule: row.schedule,
        period_minutes: period,
        minutes_since_last: Number(silence),
        limit_minutes: limit,
        reason: `silencio de ${silence} min para periodicidade de ${period} min`,
      });
    }
  }

  return { failing, stalled, unparsed };
}

async function main() {
  const argv = process.argv.slice(2);
  const { out, windowHours, ignore } = parseArgs(argv);
  const requireLive = shouldRequireLive(argv);

  const write = (payload) => {
    if (out) {
      try {
        writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`);
      } catch (error) {
        process.stderr.write(`[${CHECK}] warning: não foi possível escrever ${out} (${error.message})\n`);
      }
    }
  };

  if (!hasLiveSupabaseConfig()) {
    write({ status: 'inconclusive', reason: 'missing-config', failing: [], stalled: [] });
    concludeCheck({
      check: CHECK,
      status: requireLive ? CHECK_RESULT_STATUS.INCONCLUSIVE : CHECK_RESULT_STATUS.STATIC_PASS,
      summary:
        'sem SUPABASE_ACCESS_TOKEN+SUPABASE_PROJECT_REF (nem service_role local): cron não conferido',
      details: { reason: 'missing-config', requireLive },
    });
    return;
  }

  let rows;
  try {
    rows = await querySupabaseReadOnly(buildQuery(windowHours));
  } catch (error) {
    write({ status: 'inconclusive', reason: 'query-failed', message: error.message });
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.INCONCLUSIVE,
      summary: `consulta a cron.job_run_details falhou: ${error.message}`,
      details: { reason: 'query-failed' },
    });
    return;
  }

  if (!Array.isArray(rows)) {
    write({ status: 'inconclusive', reason: 'unexpected-shape' });
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.INCONCLUSIVE,
      summary: 'resposta inesperada da consulta (esperado array de linhas)',
      details: { reason: 'unexpected-shape' },
    });
    return;
  }

  const { failing, stalled, unparsed } = classify(rows, { ignore });
  const payload = {
    status: failing.length || stalled.length ? 'failed' : 'passed',
    window_hours: windowHours,
    jobs_total: rows.length,
    jobs_active: rows.filter((r) => r.active).length,
    failing,
    stalled,
    schedule_nao_interpretada: unparsed,
    generated_at: new Date().toISOString(),
  };
  write(payload);

  if (failing.length || stalled.length) {
    const parts = [];
    if (failing.length) {
      parts.push(
        `${failing.length} job(s) falhando: ${failing
          .map((f) => `${f.jobname}(${f.failed}/${f.failed + f.succeeded})`)
          .join(', ')}`,
      );
    }
    if (stalled.length) {
      parts.push(`${stalled.length} job(s) parado(s): ${stalled.map((s) => s.jobname).join(', ')}`);
    }
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.FAILED,
      summary: parts.join(' | '),
      details: { failing, stalled, windowHours },
    });
    return;
  }

  concludeCheck({
    check: CHECK,
    status: CHECK_RESULT_STATUS.PASSED,
    summary: `nenhum job de cron falhando ou parado nas últimas ${windowHours}h (${payload.jobs_active} ativos de ${payload.jobs_total})`,
    details: { scheduleNaoInterpretada: unparsed.length },
  });
}

// Mesmo guarda de scripts/wraparound-monitor-check.mjs: importar este arquivo
// (os testes importam `schedulePeriodMinutes`) nao pode disparar a checagem nem
// chamar process.exit.
const isMain =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((error) => {
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.INCONCLUSIVE,
      summary: `erro inesperado: ${error.message}`,
      details: { stack: error.stack?.split('\n').slice(0, 3) },
    });
  });
}
