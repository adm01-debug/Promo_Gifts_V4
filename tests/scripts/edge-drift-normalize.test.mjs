/**
 * Normalização do código baixado antes de comparar com o repositório.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const workflow = readFileSync(
  resolve(import.meta.dirname, '../../.github/workflows/edge-functions-drift-check.yml'),
  'utf8',
);
const bloco = workflow.slice(workflow.indexOf('python3 - "$target_dir" <<\'PY\''));
const script = bloco
  .slice(bloco.indexOf('\n') + 1, bloco.search(/\n\s+PY\n/))
  .split('\n')
  .map((l) => l.slice(10))
  .join('\n');
const temporarios = [];

afterEach(() => {
  for (const dir of temporarios.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('edge drift: normalização do download', () => {
  it('tira CRLF de texto acentuado já em UTF-8 e desfaz a codificação trocada', () => {
    const dir = mkdtempSync(join(tmpdir(), 'edge-norm-'));
    temporarios.push(dir);
    writeFileSync(join(dir, 'ok.ts'), 'const a = "ação";\r\n');
    writeFileSync(join(dir, 'trocado.ts'), Buffer.from('const a = "aÃ§Ã£o";\r\n', 'utf8'));
    const r = spawnSync('python3', ['-I', '-c', script, dir], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(readFileSync(join(dir, 'ok.ts'), 'utf8')).toBe('const a = "ação";\n');
    expect(readFileSync(join(dir, 'trocado.ts'), 'utf8')).toBe('const a = "ação";\n');
  });
});
