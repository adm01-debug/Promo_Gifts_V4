#!/usr/bin/env node
/**
 * check-cron-drift — E037
 *
 * Compara o inventário de cron jobs (cron.job) ao vivo contra o snapshot em
 * supabase/baseline/<B>_cron_jobs.json. Falha se um job foi criado ou
 * removido sem migration correspondente.
 *
 * Uso:
 *   node scripts/check-cron-drift.mjs [--baseline <path>]
 *
 * Variáveis de ambiente:
 *   DATABASE_URL  — string de conexão Postgres (requerida para consulta live)
 *   SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD — alternativa ao DATABASE_URL
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalPgConnection } from './lib/canonical-pg-connection.mjs';

const BASELINE_DIR = 'supabase/baseline';

function findLatestCronSnapshot() {
  const files = readdirSync(BASELINE_DIR)
    .filter((f) => /^\d{14}_cron_jobs\.json$/.test(f))
    .sort();
  if (!files.length) return null;
  return join(BASELINE_DIR, files[files.length - 1]);
}

function getDbConnection() {
  return canonicalPgConnection(process.env);
}

function queryLiveCronJobs(connection) {
  let out;
  try {
    out = execFileSync(
      'psql',
      [
        ...connection.args,
        '-t',
        '-A',
        '-c',
        // O comando pode ter segredo: só saem o hash e o nome da edge chamada.
        'SELECT COALESCE(json_agg(t ORDER BY t.jobname COLLATE "C"),\'[]\'::json) FROM (SELECT jobname,schedule,active,md5(command) AS command_md5,substring(command from \'functions/v1/([A-Za-z0-9_-]+)\') AS edge FROM cron.job) t;',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: connection.env },
    );
  } catch (e) {
    // cron schema ausente — extensão pg_cron não instalada; retorna vazio
    if (e.stderr && (e.stderr.includes('does not exist') || e.stderr.includes('schema "cron"'))) {
      return [];
    }
    throw e;
  }
  return JSON.parse(out.trim() || '[]');
}

const snapshotPath = findLatestCronSnapshot();
if (!snapshotPath) {
  console.error('Snapshot versionado de cron jobs ausente — gate fail-closed.');
  process.exit(1);
}

const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
const connection = getDbConnection();

// Migration mais nova que a fotografia e que cita o job: o comando novo é dela.
function citadoPorMigrationNova(jobname) {
  const dir = 'supabase/migrations';
  if (!existsSync(dir)) return false;
  const versao = snapshotPath.match(/(\d{14})_cron_jobs\.json$/)[1];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql') && f.slice(0, 14) > versao)
    .some((f) => readFileSync(join(dir, f), 'utf8').includes(`'${jobname}'`));
}

if (!connection) {
  console.error(
    'DATABASE_URL ou SUPABASE_PROJECT_REF+SUPABASE_DB_PASSWORD ausentes — não é permitido pular validação live.',
  );
  process.exit(1);
}

let live;
try {
  live = queryLiveCronJobs(connection);
} catch (e) {
  console.error(`Falha ao consultar cron.job: ${e.message}`);
  process.exit(1);
}

const snapshotNames = new Set(snapshot.map((r) => r.jobname));
const liveNames = new Set(live.map((r) => r.jobname));

const added = [...liveNames].filter((n) => !snapshotNames.has(n));
const removed = [...snapshotNames].filter((n) => !liveNames.has(n));
const liveByName = new Map(live.map((row) => [row.jobname, row]));
const changed = snapshot.filter((expected) => {
  const actual = liveByName.get(expected.jobname);
  if (!actual) return false;
  // Snapshot antigo não tem o hash: o comando passa a ser conferido na próxima rotação.
  let commandChanged = expected.command_md5 != null && actual.command_md5 !== expected.command_md5;
  if (commandChanged && citadoPorMigrationNova(expected.jobname)) {
    console.log(`::warning::cron ${expected.jobname}: comando mudou e há migration nova que o cita; gire o baseline.`);
    commandChanged = false;
  }
  return actual.schedule !== expected.schedule || actual.active !== expected.active || commandChanged;
});

for (const job of live) {
  if (job.edge && !existsSync(join('supabase/functions', job.edge, 'index.ts'))) {
    console.log(`::warning::cron ${job.jobname} chama a edge ${job.edge}, que não existe no repositório.`);
  }
}

if (added.length === 0 && removed.length === 0 && changed.length === 0) {
  console.log(
    `✅ Cron jobs: sem drift (${live.length} jobs, snapshot ${snapshotPath.split('/').pop()}).`,
  );
  process.exit(0);
}

console.error('\n❌ Drift de cron jobs detectado:');
for (const n of added) console.error(`  + ADICIONADO sem migration: ${n}`);
for (const n of removed) console.error(`  - REMOVIDO sem migration: ${n}`);
for (const expected of changed) {
  const actual = liveByName.get(expected.jobname);
  console.error(
    `  ~ ALTERADO sem snapshot: ${expected.jobname} ` +
      `(comando ${actual.command_md5 === expected.command_md5 || expected.command_md5 == null ? 'igual' : 'diferente'}; ` +
      `esperado schedule=${JSON.stringify(expected.schedule)}, active=${expected.active}; ` +
      `live schedule=${JSON.stringify(actual.schedule)}, active=${actual.active})`,
  );
}
console.error('\nCrie uma migration espelho ou adicione ao drift-allowlist com justificativa.');
process.exit(1);
