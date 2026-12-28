import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { vigiarArquivosVersionados } from '../global-setup-tracked-writes';

const dirs = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function repositorio() {
  const dir = mkdtempSync(join(tmpdir(), 'vigia-escrita-'));
  dirs.push(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir });
  writeFileSync(join(dir, 'versionado.json'), '{}\n');
  writeFileSync(join(dir, 'ja-editado.txt'), 'a\n');
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.email=a@b.c', '-c', 'user.name=a', 'commit', '-qm', 'inicial');
  writeFileSync(join(dir, 'ja-editado.txt'), 'editado antes da suíte\n');
  return dir;
}

describe('guarda de escrita em arquivo versionado', () => {
  it('ignora o que já estava editado e arquivo novo fora do git', () => {
    const dir = repositorio();
    const escritos = vigiarArquivosVersionados(dir);
    writeFileSync(join(dir, 'saida-temporaria.log'), 'x');
    expect(escritos()).toEqual([]);
  });

  it('aponta o arquivo versionado escrito durante a suíte, inclusive um já editado', () => {
    const dir = repositorio();
    const escritos = vigiarArquivosVersionados(dir);
    writeFileSync(join(dir, 'versionado.json'), '{"x":1}\n');
    writeFileSync(join(dir, 'ja-editado.txt'), 'de novo\n');
    expect(escritos()).toEqual(['ja-editado.txt', 'versionado.json']);
  });
});
