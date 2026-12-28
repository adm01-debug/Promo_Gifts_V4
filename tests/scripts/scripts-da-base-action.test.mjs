/**
 * Conferências que recebem credencial: rodam os scripts da base, antes do código da PR.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const load = (rel) => yaml.load(readFileSync(join(ROOT, rel), 'utf8'));
const action = load('.github/actions/scripts-da-base/action.yml');
const gates = load('.github/workflows/deploy-gates.yml');
const temporarios = [];

afterEach(() => {
  for (const dir of temporarios.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('ação scripts-da-base', () => {
  it('traz o código da base, mantém os dados da PR e permite voltar', () => {
    const root = mkdtempSync(join(tmpdir(), 'base-'));
    temporarios.push(root);
    const sh = (cmd, env = {}) =>
      spawnSync('bash', ['-euo', 'pipefail', '-c', cmd], {
        cwd: root,
        env: { PATH: process.env.PATH, HOME: root, ...env },
        encoding: 'utf8',
      });
    const git = 'git -c user.name=t -c user.email=t@t';
    const grava = (nome, texto) => writeFileSync(join(root, 'scripts', nome), texto);
    const le = (nome) => readFileSync(join(root, 'scripts', nome), 'utf8');
    mkdirSync(join(root, 'scripts'));
    grava('a.mjs', 'base');
    grava('d.json', 'base');
    sh(`git init -q && git add -A && ${git} commit -qm base`);
    const base = sh('git rev-parse HEAD').stdout.trim();
    grava('a.mjs', 'pr');
    grava('d.json', 'pr');
    grava('novo.mjs', 'pr');
    sh(`git add -A && ${git} commit -qm pr`);

    const r = sh(action.runs.steps[0].run, { BASE_SHA: base });

    expect(r.status, r.stderr).toBe(0);
    expect([le('a.mjs'), le('d.json'), le('novo.mjs')]).toEqual(['base', 'pr', 'pr']);
    sh('git restore --source=HEAD --staged --worktree -- scripts');
    expect(le('a.mjs')).toBe('pr');
    expect(sh('git status --porcelain').stdout).toBe('');
  });
});

describe('deploy-gates: credencial só antes do código da PR', () => {
  const comCredencial = (s) => /secrets\.SUPABASE_/.test(JSON.stringify(s.env ?? {}));
  const rodaCodigoDaPr = (s) =>
    /\bnpm (run|test|ci)\b/.test(s.run ?? '') ||
    Boolean(s.uses?.endsWith('setup-node-ci') && s.with?.['skip-install'] !== 'true');
  const jobs = Object.entries(gates.jobs).filter(([, job]) => job.steps?.some(comCredencial));

  it('há jobs com credencial para conferir', () => {
    expect(jobs.length).toBeGreaterThanOrEqual(4);
  });

  it.each(jobs)('%s usa os scripts da base e roda antes de qualquer npm', (_nome, job) => {
    const usa = job.steps.findIndex((s) => s.uses === './.github/actions/scripts-da-base');
    const primeiroDaPr = job.steps.findIndex(rodaCodigoDaPr);
    job.steps.forEach((s, i) => {
      if (!comCredencial(s)) return;
      expect(i).toBeGreaterThan(usa);
      expect(usa).toBeGreaterThanOrEqual(0);
      expect(rodaCodigoDaPr(s)).toBe(false);
      if (primeiroDaPr >= 0) expect(i).toBeLessThan(primeiroDaPr);
    });
  });
});
