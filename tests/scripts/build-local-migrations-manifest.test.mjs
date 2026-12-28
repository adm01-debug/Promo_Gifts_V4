/** Leitura da versão de cada migration pelo gerador do manifesto local. */
import { afterAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve(import.meta.dirname, '../../scripts/build-local-migrations-manifest.mjs');
const dir = mkdtempSync(join(tmpdir(), 'manifesto-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('build-local-migrations-manifest', () => {
  it('separa versão canônica, curta, ausente e repetida, com hash e tamanho do arquivo', () => {
    const migrations = join(dir, 'supabase', 'migrations');
    mkdirSync(migrations, { recursive: true });
    for (const nome of [
      '20260101000000_a.sql',
      '20260101000000_b.sql',
      '001_curta.sql',
      '2026062311292414001_longa.sql',
      'sem_versao.sql',
      'leia.md',
    ]) {
      writeFileSync(join(migrations, nome), `-- ${nome}\n`);
    }

    const saida = join(dir, 'manifesto.json');
    const r = spawnSync('node', [SCRIPT, saida], { cwd: dir, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    const m = JSON.parse(readFileSync(saida, 'utf8'));

    expect(m).toMatchObject({
      file_count: 5,
      entries_without_declared_version: 1,
      entries_non_canonical_version: 2,
      duplicate_version_count: 1,
    });
    expect(m.entries.map((e) => [e.path.split('/').at(-1), e.declared_version])).toEqual([
      ['001_curta.sql', '001'],
      ['20260101000000_a.sql', '20260101000000'],
      ['20260101000000_b.sql', '20260101000000'],
      ['2026062311292414001_longa.sql', '2026062311292414001'],
      ['sem_versao.sql', null],
    ]);
    const conteudo = '-- 001_curta.sql\n';
    expect(m.entries[0]).toMatchObject({
      bytes: conteudo.length,
      sha256: createHash('sha256').update(conteudo).digest('hex'),
    });
  });

  it('sem o caminho de saída sai com código 2', () => {
    expect(spawnSync('node', [SCRIPT], { cwd: dir }).status).toBe(2);
  });
});
