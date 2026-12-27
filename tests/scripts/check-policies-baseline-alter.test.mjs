/**
 * Mudança de policy por migration pendente: a trava tolera só o que a migration realmente vai mudar.
 * Roda o script de verdade numa pasta à parte, no modo que consulta o banco, com a consulta simulada.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const regra = (policyname, extra = {}) => ({
  schemaname: 'public',
  tablename: 'itens',
  policyname,
  permissive: 'PERMISSIVE',
  roles: '{authenticated}',
  cmd: 'SELECT',
  qual: 'is_admin()',
  with_check: '',
  ...extra,
});
const BASE = [regra('ler'), regra('outra'), regra('ler', { tablename: 'itens2' })];
/** Banco = base com as policies dadas trocadas (mesma tabela e nome). */
const banco = (...novas) =>
  BASE.map(
    (p) => novas.find((n) => n.tablename === p.tablename && n.policyname === p.policyname) ?? p,
  );
const antiga = regra('ler', { qual: 'regra_antiga()' });
const aberta = regra('ler', { qual: 'true', roles: '{anon}' });

const VERSAO = '20270101000000';
const ALTER = 'ALTER POLICY ler ON public.itens USING (is_admin());';
const RECRIA =
  'DROP POLICY IF EXISTS ler ON public.itens;\nCREATE POLICY ler ON public.itens FOR SELECT TO authenticated USING (is_admin());';
const linha = (texto) => `| \`${VERSAO}\` | \`a.sql\` | \`x\` | ${texto} |\n`;

let raiz;
const grava = (rel, texto) => {
  mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
  writeFileSync(path.join(raiz, rel), texto);
};
beforeEach(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'policies-baseline-'));
  for (const f of ['check-policies-baseline', 'check-result-contract'])
    cpSync(`scripts/${f}.mjs`, path.join(raiz, `scripts/${f}.mjs`));
  grava(
    'scripts/supabase-read-only-query.mjs',
    `import { readFileSync } from 'node:fs';
export const querySupabaseReadOnly = async (sql) => ({
  kind: 'live',
  source: 'teste',
  target: null,
  rows: JSON.parse(readFileSync(sql.includes('schema_migrations') ? 'livro.json' : 'banco.json', 'utf8')),
});`,
  );
  grava('supabase/baseline/schemas.txt', 'public\n');
  grava('supabase/migrations/20270102000000_b.sql', '-- mais nova');
});
afterEach(() => rmSync(raiz, { recursive: true, force: true }));

/** 0 = a trava passa; 1 = recusa. */
function trava({ vivo, sql = ALTER, aplicada = false, registro = 'pendente' }) {
  const sha256 = createHash('sha256').update(JSON.stringify(BASE)).digest('hex');
  grava(
    '.security/policies-baseline.json',
    JSON.stringify({ version: 1, pending_seed: false, sha256, policies: BASE }),
  );
  grava('banco.json', JSON.stringify(vivo));
  grava(
    'livro.json',
    JSON.stringify(
      ['20261231000000', ...(aplicada ? [VERSAO, '20270102000000'] : [])].map((version) => ({
        version,
      })),
    ),
  );
  grava(`supabase/migrations/${VERSAO}_a.sql`, sql);
  grava('supabase/MIGRATIONS_SYNC_LOG.md', linha(registro));
  return spawnSync(process.execPath, ['scripts/check-policies-baseline.mjs', '--require-live'], {
    cwd: raiz,
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  }).status;
}

it.each([
  ['ALTER pendente, banco na regra antiga', { vivo: banco(antiga) }],
  ['DROP e CREATE pendentes, banco na regra antiga', { vivo: banco(antiga), sql: RECRIA }],
  ['aplicada, banco igual à base', { vivo: BASE, aplicada: true, registro: 'aplicada' }],
  ['nome sem aspas em maiúscula', { vivo: banco(antiga), sql: ALTER.replace('ler', 'LER') }],
])('passa: %s', (_, caso) => expect(trava(caso)).toBe(0));

it.each([
  ['sem migration', { vivo: banco(aberta), sql: '-- nada' }],
  ['outra policy da mesma tabela', { vivo: banco(regra('outra', { qual: 'true' })) }],
  ['mesma policy em outra tabela', { vivo: banco({ ...aberta, tablename: 'itens2' }) }],
  ['ALTER não autoriza remover', { vivo: BASE.slice(1) }],
  ['ALTER em comentário de linha', { vivo: banco(aberta), sql: `-- ${ALTER}` }],
  ['ALTER em comentário de bloco', { vivo: banco(aberta), sql: `/* ${ALTER} */` }],
  ['DROP em comentário', { vivo: banco(aberta), sql: '-- drop policy ler on public.itens;' }],
  ['ALTER dentro de texto', { vivo: banco(aberta), sql: `select '${ALTER}';` }],
  ['ALTER de USING com o papel trocado', { vivo: banco({ ...antiga, roles: '{anon}' }) }],
  ['ALTER de USING com o comando trocado', { vivo: banco({ ...antiga, cmd: 'ALL' }) }],
  ['ALTER de USING com WITH CHECK solto', { vivo: banco({ ...antiga, with_check: 'true' }) }],
  ['já aplicada, registro ainda pendente', { vivo: banco(aberta), aplicada: true }],
  [
    'já aplicada com DROP e CREATE, registro ainda pendente',
    { vivo: banco(aberta), aplicada: true, sql: RECRIA },
  ],
  [
    'nome com " on " de outra tabela',
    { vivo: banco(aberta), sql: 'ALTER POLICY "ler on itens" ON public.itens2 USING (x());' },
  ],
])('recusa: %s', (_, caso) => expect(trava(caso)).toBe(1));
