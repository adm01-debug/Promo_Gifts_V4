/** ALTER POLICY de migration pendente: tolera a alteração da própria policy, e só ela. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const regra = (policyname, qual) => ({
  schemaname: 'public',
  tablename: 'itens',
  policyname,
  permissive: 'PERMISSIVE',
  roles: '{authenticated}',
  cmd: 'SELECT',
  qual,
  with_check: '',
});
const ANTES = [regra('ler', 'true'), regra('outra', 'antiga')];
const DEPOIS = [regra('ler', 'is_admin()'), regra('outra', 'antiga')];

let raiz;
const grava = (rel, texto) => {
  mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
  writeFileSync(path.join(raiz, rel), texto);
};
const base = (policies) =>
  grava(
    '.security/policies-baseline.json',
    JSON.stringify({
      version: 1,
      pending_seed: false,
      sha256: createHash('sha256').update(JSON.stringify(policies)).digest('hex'),
      policies,
    }),
  );
const roda = (banco) => {
  grava('banco.json', JSON.stringify(banco));
  return spawnSync(
    process.execPath,
    ['scripts/check-policies-baseline.mjs', '--from-file=banco.json'],
    { cwd: raiz, encoding: 'utf8' },
  ).status;
};

beforeEach(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'policies-baseline-'));
  for (const f of ['check-policies-baseline', 'check-result-contract', 'supabase-read-only-query'])
    cpSync(`scripts/${f}.mjs`, path.join(raiz, `scripts/${f}.mjs`));
  grava(
    'supabase/migrations/20270101000000_a.sql',
    'ALTER POLICY ler ON public.itens USING (is_admin());',
  );
  grava('supabase/migrations/20270102000000_b.sql', '-- mais nova');
  grava('supabase/MIGRATIONS_SYNC_LOG.md', '| `20270101000000` | `a.sql` | `x` | pendente |\n');
});
afterEach(() => rmSync(raiz, { recursive: true, force: true }));

describe('linha de base com ALTER POLICY pendente', () => {
  it('passa antes e depois de aplicar', () => {
    base(DEPOIS);
    expect(roda(ANTES)).toBe(0);
    expect(roda(DEPOIS)).toBe(0);
  });
  it('recusa outra policy alterada', () => {
    base(DEPOIS);
    expect(roda([ANTES[0], regra('outra', 'aberta')])).toBe(1);
  });
  it('recusa a policy removida: ALTER não autoriza remoção', () => {
    base(DEPOIS);
    expect(roda([ANTES[1]])).toBe(1);
  });
  it('sem migration pendente, recusa a alteração', () => {
    grava('supabase/MIGRATIONS_SYNC_LOG.md', '| `20270101000000` | `a.sql` | `x` | aplicada |\n');
    base(DEPOIS);
    expect(roda(ANTES)).toBe(1);
  });
});
