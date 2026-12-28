/**
 * Rotação do baseline (schema-snapshot-export) e conferência dos jobs de cron.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { afterEach, describe, expect, it } from 'vitest';
import { summarizeBaselineChanges } from '../../scripts/drift-baseline.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const workflow = yaml.load(
  readFileSync(join(ROOT, '.github/workflows/schema-snapshot-export.yml'), 'utf8'),
);
const aplica = workflow.jobs['commit-snapshot'].steps.find(
  (s) => s.name === 'Aplica o snapshot no checkout',
);
const temporarios = [];

afterEach(() => {
  for (const dir of temporarios.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function pasta() {
  const dir = mkdtempSync(join(tmpdir(), 'rotacao-'));
  temporarios.push(dir);
  return dir;
}

function grava(root, rel, texto) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), texto);
}

const sha = (dir, nomes) => spawnSync('sha256sum', nomes, { cwd: dir, encoding: 'utf8' }).stdout;

/** Checkout com o baseline e o backup antigos, mais o que o export baixou. */
function roda({ backupNovo, antigos = ['2026-01-05'] }) {
  const root = pasta();
  const temp = pasta();
  symlinkSync(join(ROOT, 'scripts'), join(root, 'scripts'));
  grava(root, 'supabase/baseline/1_baseline_schema.sql', 'GRANT SELECT ON TABLE a TO anon;\n');
  grava(root, 'supabase/baseline/1_migration_hashes.json', '{}');
  grava(root, 'supabase/migrations-snapshot/x.sql', '');
  for (const data of antigos) {
    grava(root, `docs/db/BACKUP_SCHEMA_ONLY_${data}.sql`, 'x'.repeat(1000));
    grava(root, `docs/db/LEDGER_DATA_${data}.sql`, 'a\nb\n');
    grava(root, `docs/db/BACKUP_CHECKSUMS_${data}.txt`, 'c\n');
  }
  grava(temp, 'snapshot/migrations-snapshot/x.sql', '');
  const base = '20270101000000';
  grava(temp, `snapshot/baseline/${base}_baseline_schema.sql`, 'CREATE TABLE b (id int);\n');
  grava(temp, `snapshot/baseline/${base}_ledger_versions.json`, '{}');
  grava(temp, `snapshot/baseline/${base}_migration_hashes.json`, '{}');
  const hoje = 'BACKUP_SCHEMA_ONLY_2026-02-02.sql';
  grava(temp, `e072-recovery/${hoje}`, backupNovo);
  grava(temp, 'e072-recovery/LEDGER_DATA_2026-02-02.sql', 'a\nb\n');
  grava(
    temp,
    'e072-recovery/BACKUP_CHECKSUMS_2026-02-02.txt',
    sha(join(temp, 'e072-recovery'), [hoje, 'LEDGER_DATA_2026-02-02.sql']),
  );
  const summary = join(temp, 'summary.md');
  const result = spawnSync('bash', ['-c', aplica.run.replaceAll('${{ runner.temp }}', temp)], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      SNAP: join(temp, 'snapshot'),
      RUNNER_TEMP: temp,
      GITHUB_STEP_SUMMARY: summary,
    },
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stderr: result.stderr,
    baseline: readdirSync(join(root, 'supabase/baseline')).sort(),
    backups: readdirSync(join(root, 'docs/db'))
      .filter((f) => f.startsWith('BACKUP_SCHEMA_ONLY_'))
      .sort(),
    resumo: existsSync(summary) ? readFileSync(summary, 'utf8') : '',
  };
}

describe('rotação do baseline', () => {
  it('leva o manifesto de hashes junto, mostra o que mudou e guarda o backup anterior', () => {
    const r = roda({ backupNovo: 'y'.repeat(1100), antigos: ['2025-12-29', '2026-01-05'] });
    expect(r.status, r.stderr).toBe(0);
    expect(r.baseline).toContain('20270101000000_migration_hashes.json');
    expect(r.baseline).not.toContain('1_migration_hashes.json');
    expect(r.backups).toEqual([
      'BACKUP_SCHEMA_ONLY_2026-01-05.sql',
      'BACKUP_SCHEMA_ONLY_2026-02-02.sql',
    ]);
    expect(r.resumo).toContain('- GRANT SELECT ON TABLE a TO anon;');
    expect(r.resumo).toContain('+ CREATE TABLE b (id int);');
  });

  it('não troca o backup por um bem menor', () => {
    const r = roda({ backupNovo: 'y'.repeat(100) });
    expect(r.status, r.stderr).toBe(0);
    expect(r.backups).toEqual(['BACKUP_SCHEMA_ONLY_2026-01-05.sql']);
  });

  it('sem diferença de cabeçalho não há resumo', () => {
    expect(summarizeBaselineChanges('CREATE TABLE a (x int);', 'CREATE TABLE a (x int);')).toBe('');
  });
});

describe('check-cron-drift confere também o comando', () => {
  function roda(vivo, migration) {
    const root = pasta();
    if (migration) grava(root, `supabase/migrations/${migration}`, "select cron.schedule('a', '* * * * *', 'x');");
    symlinkSync(join(ROOT, 'scripts'), join(root, 'scripts'));
    grava(
      root,
      'supabase/baseline/20270101000000_cron_jobs.json',
      JSON.stringify([{ jobname: 'a', schedule: '* * * * *', active: true, command_md5: 'h1' }]),
    );
    grava(root, 'bin/psql', `#!/bin/bash\necho '${JSON.stringify([vivo])}'\n`);
    chmodSync(join(root, 'bin/psql'), 0o755);
    return spawnSync(process.execPath, [join(ROOT, 'scripts/check-cron-drift.mjs')], {
      cwd: root,
      env: {
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        SUPABASE_PROJECT_REF: 'doufsxqlfjyuvxuezpln',
        PGHOST: 'aws-1-sa-east-1.pooler.supabase.com',
        PGPORT: '5432',
        PGDATABASE: 'postgres',
        PGUSER: 'postgres.doufsxqlfjyuvxuezpln',
        PGPASSWORD: 'fixture',
      },
      encoding: 'utf8',
    });
  }
  const job = { jobname: 'a', schedule: '* * * * *', active: true, command_md5: 'h1', edge: null };

  it('comando igual passa; comando trocado acusa', () => {
    expect(roda(job).status).toBe(0);
    expect(roda({ ...job, command_md5: 'h2' }).status).toBe(1);
    // migration posterior à fotografia que recria o job explica o comando novo; anterior, não
    expect(roda({ ...job, command_md5: 'h2' }, '20270102000000_cron.sql').status).toBe(0);
    expect(roda({ ...job, command_md5: 'h2' }, '20260101000000_cron.sql').status).toBe(1);
  });
});
