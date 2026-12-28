import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve(process.cwd(), 'scripts/check-no-skip-p0.mjs');
const roots = [];

function run(files, args = []) {
  const root = mkdtempSync(join(tmpdir(), 'no-skip-p0-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
}

// Montado em partes para este arquivo não casar com buscas por `.skip(` no repo.
const call = (name) => `${name}('caso', () => {});\n`;

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('check-no-skip-p0', () => {
  it.each([
    'it.skip',
    'it.only',
    'describe.skip',
    'describe.only',
    'test.fixme',
    'it.skipIf',
    'it.concurrent.only',
    'it.skip.each',
    'xit',
  ])('reprova %s em tests/p0', (name) => {
    const result = run({ 'tests/p0/a.test.ts': call(name) });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('tests/p0/a.test.ts:1');
  });

  it('aceita it.todo e menção em comentário', () => {
    const result = run({
      'tests/p0/a.test.ts': `// era \`it.skip\`.\n${call('it.todo')}${call('it')}`,
    });

    expect(result.status).toBe(0);
  });

  it('em e2e P0 só avisa, salvo com --strict', () => {
    const files = { 'e2e/flows/p0/a.spec.ts': call('test.skip') };

    expect(run(files).status).toBe(0);
    expect(run(files, ['--strict']).status).toBe(1);
  });
});
