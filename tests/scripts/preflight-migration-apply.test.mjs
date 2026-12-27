// PLANO_DBA E15 — testa scripts/preflight-migration-apply.mjs, a checagem
// somente-leitura usada pelos jobs `preflight`/`post-check` de
// .github/workflows/db-apply-migration.yml antes/depois de aplicar uma
// migration única.
//
// Mesmo padrão de tests/scripts/check-anon-write-grants.test.mjs (E22):
// funções puras testadas por unidade + integração CLI real sem credenciais
// (static-pass / inconclusive), sem tocar em nenhum banco.
import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  detectBlockingDdl,
  detectDestructiveWithoutBackup,
  detectNonTransactionalDdl,
  detectSecurityDefinerWithoutPgTemp,
  evaluatePreflight,
  findMigrationFiles,
  hasRollbackHeader,
  parseOptOut,
} from '../../scripts/preflight-migration-apply.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = resolve(ROOT, 'scripts/preflight-migration-apply.mjs');

const temporaryRoots = [];
afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function tempMigrationsDir() {
  const root = mkdtempSync(join(tmpdir(), 'preflight-migrations-'));
  temporaryRoots.push(root);
  return root;
}

const ROLLBACK_HEADER = '-- Rollback: DROP VIEW public.example;\n';

// ─── findMigrationFiles ─────────────────────────────────────────────────────

describe('findMigrationFiles', () => {
  it('devolve [] quando nenhum arquivo bate com o prefixo', () => {
    const dir = tempMigrationsDir();
    writeFileSync(join(dir, '20260101000000_other.sql'), 'select 1;');
    expect(findMigrationFiles('20260102000000', dir)).toEqual([]);
  });

  it('encontra exatamente um arquivo quando o prefixo é único', () => {
    const dir = tempMigrationsDir();
    writeFileSync(join(dir, '20260101000000_create_view.sql'), 'select 1;');
    expect(findMigrationFiles('20260101000000', dir)).toEqual(['20260101000000_create_view.sql']);
  });

  it('encontra múltiplos arquivos em colisão de prefixo (caso E10)', () => {
    const dir = tempMigrationsDir();
    writeFileSync(join(dir, '20260101000000_a.sql'), 'select 1;');
    writeFileSync(join(dir, '20260101000000_b.sql'), 'select 2;');
    expect(findMigrationFiles('20260101000000', dir)).toEqual([
      '20260101000000_a.sql',
      '20260101000000_b.sql',
    ]);
  });

  it('devolve [] quando o diretório não existe', () => {
    expect(findMigrationFiles('20260101000000', '/tmp/nao-existe-preflight')).toEqual([]);
  });
});

// ─── hasRollbackHeader ──────────────────────────────────────────────────────

describe('hasRollbackHeader', () => {
  it('reconhece "-- Rollback:" no cabeçalho', () => {
    expect(hasRollbackHeader(`${ROLLBACK_HEADER}CREATE VIEW public.example AS SELECT 1;`)).toBe(true);
  });

  it('é case-insensitive', () => {
    expect(hasRollbackHeader('-- ROLLBACK: drop it\nselect 1;')).toBe(true);
  });

  it('devolve false sem cabeçalho de rollback', () => {
    expect(hasRollbackHeader('-- apenas um comentário qualquer\nselect 1;')).toBe(false);
  });

  it('ignora "-- Rollback:" fora das primeiras N linhas', () => {
    const filler = Array.from({ length: 45 }, () => '-- linha de preenchimento').join('\n');
    expect(hasRollbackHeader(`${filler}\n-- Rollback: drop it\n`)).toBe(false);
  });
});

// ─── detectNonTransactionalDdl ──────────────────────────────────────────────

describe('detectNonTransactionalDdl', () => {
  it('devolve [] para SQL transacional normal', () => {
    expect(detectNonTransactionalDdl('CREATE VIEW public.x AS SELECT 1;')).toEqual([]);
  });

  it('detecta CREATE INDEX CONCURRENTLY', () => {
    expect(detectNonTransactionalDdl('CREATE INDEX CONCURRENTLY idx_x ON public.t(a);').length).toBe(1);
  });

  it('detecta VACUUM e ALTER SYSTEM juntos', () => {
    expect(detectNonTransactionalDdl('VACUUM public.t;\nALTER SYSTEM SET x = 1;').length).toBe(2);
  });
});

// ─── evaluatePreflight ──────────────────────────────────────────────────────

describe('evaluatePreflight — modo padrão (pré-aplicação)', () => {
  it('passa quando arquivo único, rollback presente, ainda não no ledger', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE VIEW public.x AS SELECT 1;`,
      isInLedger: false,
      expectApplied: false,
      rollbackExists: true,
    });
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
  });

  it('falha quando nenhum arquivo é encontrado', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: [],
      sqlContent: null,
      isInLedger: false,
      expectApplied: false,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('nenhum arquivo'))).toBe(true);
  });

  it('falha em colisão de prefixo (mais de um arquivo)', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_a.sql', '20260101000000_b.sql'],
      sqlContent: null,
      isInLedger: false,
      expectApplied: false,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('colidem'))).toBe(true);
  });

  it('falha sem cabeçalho de rollback', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: 'CREATE VIEW public.x AS SELECT 1;',
      isInLedger: false,
      expectApplied: false,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('rollback'))).toBe(true);
  });

  it('falha quando a versão já está no ledger (reaplicação)', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE VIEW public.x AS SELECT 1;`,
      isInLedger: true,
      expectApplied: false,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('já está em'))).toBe(true);
  });

  it('CONCURRENTLY sem opt-out bloqueia (E63)', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE INDEX CONCURRENTLY idx_x ON public.t(a);`,
      isInLedger: false,
      expectApplied: false,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.toLowerCase().includes('concurrently'))).toBe(true);
    // nonTransactionalDdl ainda está presente para backwards compat
    expect(result.nonTransactionalDdl.length).toBe(1);
  });

  it('CONCURRENTLY com opt-out completo passa (E63)', () => {
    const optOutHeader = `${ROLLBACK_HEADER}-- transaction: none\n-- approved-by: joaquim\n`;
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${optOutHeader}CREATE INDEX CONCURRENTLY idx_x ON public.t(a);`,
      isInLedger: false,
      expectApplied: false,
      rollbackExists: true,
    });
    expect(result.ok).toBe(true);
  });
});

// ─── parseOptOut ────────────────────────────────────────────────────────────

describe('parseOptOut (E63)', () => {
  it('devolve false/null quando não há opt-out', () => {
    const r = parseOptOut('SELECT 1;');
    expect(r.transactionNone).toBe(false);
    expect(r.approvedBy).toBeNull();
  });

  it('detecta transaction: none', () => {
    expect(parseOptOut('-- transaction: none\n-- approved-by: joaquim\n').transactionNone).toBe(true);
  });

  it('detecta approved-by', () => {
    expect(parseOptOut('-- approved-by: joaquim').approvedBy).toBe('joaquim');
  });

  it('só transaction: none sem approved-by não configura opt-out completo', () => {
    const r = parseOptOut('-- transaction: none\n');
    expect(r.transactionNone).toBe(true);
    expect(r.approvedBy).toBeNull();
  });

  it('ignora opt-out fora das primeiras 40 linhas', () => {
    const filler = Array.from({ length: 42 }, () => '-- linha').join('\n');
    const r = parseOptOut(`${filler}\n-- transaction: none\n-- approved-by: joaquim\n`);
    expect(r.transactionNone).toBe(false);
  });
});

// ─── detectBlockingDdl ──────────────────────────────────────────────────────

describe('detectBlockingDdl (E63)', () => {
  it('devolve [] para SQL transacional simples', () => {
    expect(detectBlockingDdl('CREATE VIEW public.x AS SELECT 1;')).toEqual([]);
  });

  it('bloqueia CONCURRENTLY sem opt-out', () => {
    const r = detectBlockingDdl('CREATE INDEX CONCURRENTLY idx ON t(a);');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].toLowerCase()).toContain('concurrently');
  });

  it('não bloqueia CONCURRENTLY com opt-out', () => {
    expect(
      detectBlockingDdl('CREATE INDEX CONCURRENTLY idx ON t(a);', { hasTransactionNoneOptOut: true }),
    ).toEqual([]);
  });

  it('nao bloqueia CONCURRENTLY dentro de literal de COMMENT', () => {
    // Caso medido no run 45912213400: a migration 20261126230000 documenta no
    // COMMENT que o cron 47 usa refresh CONCURRENTLY. Nao ha DDL aqui.
    const sql = `COMMENT ON VIEW public.mv_product_compositions IS
  'VIEW publica (refresh CONCURRENTLY pelo cron 47). NAO rode REFRESH aqui.';`;
    expect(detectBlockingDdl(sql)).toEqual([]);
  });

  it('nao bloqueia CONCURRENTLY dentro de corpo dollar-quoted', () => {
    const sql = `CREATE OR REPLACE FUNCTION public.f() RETURNS text
LANGUAGE sql AS $fn$ SELECT 'CONCURRENTLY'::text $fn$;`;
    expect(detectBlockingDdl(sql)).toEqual([]);
  });

  it('continua bloqueando CONCURRENTLY real ao lado de um literal', () => {
    const sql = `COMMENT ON VIEW public.v IS 'refresh CONCURRENTLY';
CREATE INDEX CONCURRENTLY idx ON public.t(a);`;
    const r = detectBlockingDdl(sql);
    expect(r.length).toBe(1);
    expect(r[0].toLowerCase()).toContain('concurrently');
  });

  it('bloqueia CONCURRENTLY passado a EXECUTE dinamico', () => {
    const sql = `DO $do$ BEGIN EXECUTE 'CREATE INDEX CONCURRENTLY idx ON public.t(a)'; END $do$;`;
    const r = detectBlockingDdl(sql);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].toLowerCase()).toContain('concurrently');
  });

  it('bloqueia CONCURRENTLY dinamico via format()', () => {
    const sql = `DO $do$ BEGIN EXECUTE format('CREATE INDEX CONCURRENTLY %I ON public.t(a)', 'idx'); END $do$;`;
    expect(detectBlockingDdl(sql).length).toBeGreaterThan(0);
  });

  it('bloqueia BEGIN de topo sem opt-out', () => {
    const r = detectBlockingDdl('BEGIN;\nSELECT 1;\nCOMMIT;');
    expect(r.some((m) => m.toLowerCase().includes('begin'))).toBe(true);
  });

  it('bloqueia ALTER TYPE … ADD VALUE sem opt-out', () => {
    const r = detectBlockingDdl("ALTER TYPE public.status ADD VALUE 'pending';");
    expect(r.some((m) => m.toLowerCase().includes('alter type'))).toBe(true);
  });

  it('bloqueia DROP TABLE sem IF EXISTS mesmo com opt-out', () => {
    const r = detectBlockingDdl('DROP TABLE public.foo;', { hasTransactionNoneOptOut: true });
    expect(r.some((m) => m.toLowerCase().includes('drop sem if exists'))).toBe(true);
  });

  it('não bloqueia DROP TABLE IF EXISTS', () => {
    const r = detectBlockingDdl('DROP TABLE IF EXISTS public.foo;');
    expect(r.filter((m) => m.toLowerCase().includes('drop'))).toHaveLength(0);
  });

  it('não bloqueia DDL perigosa citada só dentro de um bloco de comentário /* */', () => {
    const sql = [
      '/* histórico: antes desta migration tínhamos',
      '   DROP TABLE public.foo;',
      '   removido manualmente em 2026-01, mantido aqui só como nota. */',
      'CREATE VIEW public.x AS SELECT 1;',
    ].join('\n');
    // Antes da correção: só comentários de linha (--) eram removidos antes
    // de testar os padrões bloqueantes — um DROP sem IF EXISTS dentro de um
    // bloco /* ... */ (puramente documentação) bloqueava a migration à toa.
    expect(detectBlockingDdl(sql)).toEqual([]);
  });
});

describe('evaluatePreflight — --expect-applied (pós-aplicação)', () => {
  it('passa quando a versão já está no ledger', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE VIEW public.x AS SELECT 1;`,
      isInLedger: true,
      expectApplied: true,
    });
    expect(result.ok).toBe(true);
  });

  it('falha quando a versão NÃO está no ledger', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE VIEW public.x AS SELECT 1;`,
      isInLedger: false,
      expectApplied: true,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('NÃO aparece'))).toBe(true);
  });
});

describe('evaluatePreflight — --repair-only (registra sem aplicar SQL)', () => {
  it('passa quando a versão já está no ledger (caso que repair-only existe para tratar)', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE VIEW public.x AS SELECT 1;`,
      isInLedger: true,
      expectApplied: false,
      repairOnly: true,
      rollbackExists: true,
    });
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
  });

  it('falha quando a versão NÃO está no ledger (nada para reconciliar)', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE VIEW public.x AS SELECT 1;`,
      isInLedger: false,
      expectApplied: false,
      repairOnly: true,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('NÃO está em'))).toBe(true);
  });
});

// ─── Integração: CLI real, sem credenciais ──────────────────────────────────

describe('CLI (sem credenciais Supabase)', () => {
  it('exit 2 sem --version', () => {
    const env = { ...process.env };
    delete env.SUPABASE_ACCESS_TOKEN;
    delete env.SUPABASE_PROJECT_REF;
    const result = spawnSync('node', [SCRIPT], { cwd: ROOT, env, encoding: 'utf8' });
    expect(result.status).toBe(2);
  });

  it('degrada para static-pass (exit 0) com --version mas sem credenciais', () => {
    const env = { ...process.env };
    delete env.SUPABASE_ACCESS_TOKEN;
    delete env.SUPABASE_PROJECT_REF;
    const result = spawnSync('node', [SCRIPT, '--version=99999999999999'], { cwd: ROOT, env, encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).toContain('static-pass');
  });

  it('degrada para inconclusive (exit 2) com --require-live e sem credenciais', () => {
    const env = { ...process.env };
    delete env.SUPABASE_ACCESS_TOKEN;
    delete env.SUPABASE_PROJECT_REF;
    const result = spawnSync(
      'node',
      [SCRIPT, '--version=99999999999999', '--require-live'],
      { cwd: ROOT, env, encoding: 'utf8' },
    );
    expect(result.status).toBe(2);
    expect(result.stdout + result.stderr).toContain('inconclusive');
  });
});

describe('detectSecurityDefinerWithoutPgTemp', () => {
  const fn = (setPath) => `CREATE OR REPLACE FUNCTION public.f(a int)\n RETURNS int\n LANGUAGE sql\n SECURITY DEFINER\n ${setPath}\nAS $$ SELECT 1 $$;`;
  it('aceita SET search_path TO com pg_temp (formato do pg_dump)', () => {
    expect(detectSecurityDefinerWithoutPgTemp(fn("SET search_path TO 'public', 'pg_catalog', 'pg_temp'"))).toEqual([]);
  });
  it('aceita SET search_path = com pg_temp', () => {
    expect(detectSecurityDefinerWithoutPgTemp(fn('SET search_path = pg_catalog, pg_temp'))).toEqual([]);
  });
  it('aceita SET search_path= sem espaço após o igual', () => {
    expect(detectSecurityDefinerWithoutPgTemp(fn('SET search_path=public, pg_temp'))).toEqual([]);
  });
  it('acusa SET search_path TO sem pg_temp', () => {
    expect(detectSecurityDefinerWithoutPgTemp(fn("SET search_path TO 'public'"))).toEqual(['public.f']);
  });
  it('aceita identificador entre aspas com $ no search_path (\"$user\")', () => {
    expect(detectSecurityDefinerWithoutPgTemp(fn('SET search_path = "$user", public, pg_temp'))).toEqual([]);
  });
  it('acusa pg_temp mencionado só no corpo, fora do valor do search_path', () => {
    const sql = "CREATE OR REPLACE FUNCTION public.f(a int)\n RETURNS int\n LANGUAGE sql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $$ SELECT 1 /* pg_temp */, 'pg_temp' $$;";
    expect(detectSecurityDefinerWithoutPgTemp(sql)).toEqual(['public.f']);
  });
});

describe('parseOptOut — aprovação humana não pode ser forjada por texto explicativo', () => {
  it('linha própria "-- approved-by: nome" vale', () => {
    expect(parseOptOut('-- transaction: none\n-- approved-by: comercial@empresa.com.br (E069)\nSELECT 1;').approvedBy).toBe('comercial@empresa.com.br (E069)');
  });
  it('approved-by citado no meio de um comentário NÃO vale (falso aprovador)', () => {
    const sql = '-- transaction: none\n-- (o opt-out exige também a\n--  linha "-- approved-by: <nome>", que é a aprovação humana do dono — adicionar ao aplicar.)\nSELECT 1;';
    expect(parseOptOut(sql).approvedBy).toBeNull();
  });
  it('marcador <nome> não vale como aprovador', () => {
    expect(parseOptOut('-- transaction: none\n-- approved-by: <nome>\nSELECT 1;').approvedBy).toBeNull();
  });
  it('a 20261108223000 da pilha fica SEM aprovação até o dono adicioná-la', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../supabase/migrations');
    const f = readdirSync(dir).find((n) => n.startsWith('20261108223000_'));
    expect(parseOptOut(readFileSync(join(dir, f), 'utf8'))).toMatchObject({ transactionNone: true, approvedBy: null });
  });
});

describe('parseOptOut — mutações que sobreviviam (âncoras e marcadores)', () => {
  it('approved-by depois de código na mesma linha não vale (âncora ^)', () => {
    expect(parseOptOut('-- transaction: none\nSELECT 1; -- approved-by: Fulano Real\n').approvedBy).toBeNull();
  });
  it('transaction: none depois de código não vale (âncora ^)', () => {
    expect(parseOptOut('SELECT 1; -- transaction: none\n-- approved-by: Fulano Real\n').transactionNone).toBe(false);
  });
  it('indentação antes do -- é aceita', () => {
    expect(parseOptOut('  -- transaction: none\n  -- approved-by: Fulano Real\n')).toMatchObject({ transactionNone: true, approvedBy: 'Fulano Real' });
  });
  it('aspas e <…> no nome não valem', () => {
    expect(parseOptOut('-- transaction: none\n-- approved-by: "Fulano"\n').approvedBy).toBeNull();
    expect(parseOptOut('-- transaction: none\n-- approved-by: Fulano <nome>\n').approvedBy).toBeNull();
  });
  it('marcadores (TODO, xxx, nome) não valem; a primeira linha com nome real vale', () => {
    for (const v of ['TODO', 'xxx', 'nome', '...', '-']) expect(parseOptOut(`-- transaction: none\n-- approved-by: ${v}\n`).approvedBy, v).toBeNull();
    expect(parseOptOut('-- transaction: none\n-- approved-by: <nome>\n-- approved-by: comercial@empresa.com.br\n').approvedBy).toBe('comercial@empresa.com.br');
  });
  it('transaction: none-ish não vale como opt-out', () => {
    expect(parseOptOut('-- transaction: none-ish\n').transactionNone).toBe(false);
  });
});

// ─── detectDestructiveWithoutBackup ─────────────────────────────────────────

describe('detectDestructiveWithoutBackup', () => {
  it('devolve [] para SQL sem comando destrutivo', () => {
    expect(detectDestructiveWithoutBackup('CREATE VIEW public.x AS SELECT 1;')).toEqual([]);
  });

  it('bloqueia DROP TABLE sem backup nem opt-out', () => {
    const findings = detectDestructiveWithoutBackup('DROP TABLE IF EXISTS public.pedidos;');
    expect(findings.length).toBe(1);
    expect(findings[0]).toContain('DROP TABLE: pedidos');
  });

  it('bloqueia DROP COLUMN sem backup nem opt-out', () => {
    const findings = detectDestructiveWithoutBackup('ALTER TABLE public.quotes DROP COLUMN legacy_field;');
    expect(findings[0]).toContain('DROP COLUMN: quotes.legacy_field');
  });

  it('bloqueia TRUNCATE sem backup nem opt-out', () => {
    expect(detectDestructiveWithoutBackup('TRUNCATE public.logs;').length).toBe(1);
  });

  it('bloqueia ALTER COLUMN ... TYPE sem backup nem opt-out', () => {
    expect(detectDestructiveWithoutBackup('ALTER TABLE public.t ALTER COLUMN x TYPE integer;').length).toBe(1);
  });

  it('bloqueia DELETE FROM sem WHERE', () => {
    const findings = detectDestructiveWithoutBackup('DELETE FROM public.rate_limits;');
    expect(findings[0]).toContain('DELETE sem WHERE: rate_limits');
  });

  it('NÃO bloqueia DELETE FROM com WHERE', () => {
    expect(detectDestructiveWithoutBackup("DELETE FROM public.rate_limits WHERE created_at < now() - interval '1 day';")).toEqual([]);
  });

  it('passa quando o arquivo cria uma tabela _backup_*', () => {
    const sql = 'CREATE TABLE public._backup_pedidos_20261210 AS SELECT * FROM public.pedidos;\nDROP TABLE public.pedidos;';
    expect(detectDestructiveWithoutBackup(sql)).toEqual([]);
  });

  it('passa quando o arquivo cria uma tabela *_bkp_* (convenção alternativa já em uso no repo)', () => {
    const sql = 'CREATE TABLE public.pedidos_bkp_20261210 AS SELECT * FROM public.pedidos;\nTRUNCATE public.pedidos;';
    expect(detectDestructiveWithoutBackup(sql)).toEqual([]);
  });

  it('passa com o opt-out completo de cabeçalho', () => {
    const sql = '-- destructive: no-backup-needed\n-- justification: tabela de scratch, 0 linhas em produção\nDROP TABLE public.scratch;';
    expect(detectDestructiveWithoutBackup(sql)).toEqual([]);
  });

  it('opt-out só com "no-backup-needed" sem justification não vale', () => {
    const sql = '-- destructive: no-backup-needed\nDROP TABLE public.scratch;';
    expect(detectDestructiveWithoutBackup(sql).length).toBe(1);
  });

  it('DROP TABLE dentro de comentário não conta', () => {
    expect(detectDestructiveWithoutBackup('-- histórico: DROP TABLE public.old;\nCREATE VIEW public.x AS SELECT 1;')).toEqual([]);
  });

  it('evaluatePreflight bloqueia migration destrutiva sem backup', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}DROP TABLE public.pedidos;`,
      isInLedger: false,
      expectApplied: false,
      rollbackExists: true,
    });
    expect(result.ok).toBe(false);
    expect(result.problems.some((p) => p.includes('Comando destrutivo sem backup'))).toBe(true);
  });

  it('evaluatePreflight passa quando a migration destrutiva tem backup no mesmo arquivo', () => {
    const result = evaluatePreflight({
      version: '20260101000000',
      files: ['20260101000000_x.sql'],
      sqlContent: `${ROLLBACK_HEADER}CREATE TABLE public._backup_pedidos_20260101 AS SELECT * FROM public.pedidos;\nDROP TABLE IF EXISTS public.pedidos;`,
      isInLedger: false,
      expectApplied: false,
      rollbackExists: true,
    });
    expect(result.ok).toBe(true);
  });
});
