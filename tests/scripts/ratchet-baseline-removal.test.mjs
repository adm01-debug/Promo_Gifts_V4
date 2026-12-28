/**
 * Catracas de tsc e de bundle: apagar o arquivo, um limite ou um chunk crítico não pode passar.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const temporarios = [];

afterEach(() => {
  for (const dir of temporarios.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function repo(arquivos) {
  const root = mkdtempSync(join(tmpdir(), 'catraca-'));
  temporarios.push(root);
  const git = (...args) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: root,
      encoding: 'utf8',
    }).stdout.trim();
  git('init', '-q');
  for (const [nome, texto] of Object.entries(arquivos)) writeFileSync(join(root, nome), texto);
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return { root, base: git('rev-parse', 'HEAD') };
}

const roda = (cmd, args, root, base) =>
  spawnSync(cmd, args, {
    cwd: root,
    env: { PATH: process.env.PATH, GITHUB_BASE_SHA: base },
    encoding: 'utf8',
  });

describe('tsc-unused-ratchet --check-ratchet', () => {
  const script = join(ROOT, 'scripts/tsc-unused-ratchet.sh');

  it('reprova quando o arquivo da base some', () => {
    const { root, base } = repo({ '.tsc-ratchet-baseline': '10\n' });
    rmSync(join(root, '.tsc-ratchet-baseline'));
    expect(roda('sh', [script, '--check-ratchet'], root, base).status).toBe(1);
  });

  it('passa quando nem a base tem o arquivo', () => {
    const { root, base } = repo({ 'x.txt': '' });
    expect(roda('sh', [script, '--check-ratchet'], root, base).status).toBe(0);
  });
});

describe('check-bundle-size --check-ratchet', () => {
  const script = join(ROOT, 'scripts/check-bundle-size.mjs');
  const baseline = {
    limits: { maxChunkBytes: 100, maxTotalBytes: 200, regressionThresholdPct: 15 },
    criticalChunks: { react: { maxBytes: 50, label: 'React' } },
  };

  function com(atual) {
    const { root, base } = repo({ 'bundle-size-baseline.json': JSON.stringify(baseline) });
    writeFileSync(join(root, 'bundle-size-baseline.json'), JSON.stringify(atual));
    mkdirSync(join(root, 'dist/assets'), { recursive: true });
    writeFileSync(join(root, 'dist/assets/react-abc12345.js'), 'x');
    return roda(process.execPath, [script, '--check-ratchet'], root, base);
  }

  it.each([
    [{ ...baseline, criticalChunks: {} }, 'criticalChunks.react: removido'],
    [{ ...baseline, limits: { maxChunkBytes: 100 } }, 'limits.maxTotalBytes: removido'],
    [
      { ...baseline, limits: { ...baseline.limits, regressionThresholdPct: 90 } },
      'regressionThresholdPct',
    ],
  ])('reprova afrouxamento %#', (atual, motivo) => {
    const r = com(atual);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(motivo);
  });

  it('baseline igual passa', () => {
    expect(com(baseline).status).toBe(0);
  });
});
