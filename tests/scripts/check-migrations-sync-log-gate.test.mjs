// PLANO_DBA E48 — testa scripts/check-migrations-sync-log-gate.mjs, o gate
// que exige uma linha de recibo em supabase/MIGRATIONS_SYNC_LOG.md (versão
// entre crases markdown, em qualquer tabela do arquivo) para toda migration
// nova/modificada tocada por uma PR. É 100% local/git — sem credencial
// Supabase — então os testes cobrem as funções puras (extração de versão,
// extração de registradas, avaliação do gate) e o `runCheck` fim-a-fim com
// `diffOutput`/`logContent` injetados (sem depender de um git real).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHECK_RESULT_STATUS } from '../../scripts/check-result-contract.mjs';
import {
  addedOrRenamedMigrationFilenames,
  changedMigrationFilenames,
  evaluateSyncLogGate,
  extractMigrationVersion,
  extractRegisteredVersions,
  isCommentOnlyAddition,
  isPgTempScriptChange, isNonExecutableChange,
  resolveBaseRef,
  runCheck,
} from '../../scripts/check-migrations-sync-log-gate.mjs';

// Caminho composto em runtime: os nomes abaixo são fixtures deliberadamente
// inexistentes e não devem ser confundidos com referências documentais reais.
const migrationPath = (filename) => ['supabase', 'migrations', filename].join('/');

const temporaryRoots = [];
afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function tempDir(prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  temporaryRoots.push(root);
  return root;
}

// ─── extractMigrationVersion ────────────────────────────────────────────────

describe('extractMigrationVersion', () => {
  it('extrai o prefixo canônico de 14 dígitos', () => {
    expect(extractMigrationVersion('20260916155725_catalog_stats.sql')).toBe('20260916155725');
  });

  it('extrai um prefixo malformado de 19 dígitos (achado real da E09)', () => {
    expect(
      extractMigrationVersion('2026062311292414001_add_full_path_readable_propagation_triggers.sql'),
    ).toBe('2026062311292414001');
  });

  it('devolve null quando o nome não começa com dígitos seguidos de "_"', () => {
    expect(extractMigrationVersion('README.sql')).toBeNull();
    expect(extractMigrationVersion('bugalert1_sem_prefixo.sql')).toBeNull();
  });
});

// ─── extractRegisteredVersions ──────────────────────────────────────────────

describe('extractRegisteredVersions', () => {
  it('extrai versões canônicas e não-canônicas entre crases', () => {
    const log = [
      '| `20260916155725` | ... |',
      '| `20260623_bugalert1` | ... |',
      '| `2026062311292414001` | ... |',
    ].join('\n');
    const versions = extractRegisteredVersions(log);
    expect(versions).toEqual(
      new Set(['20260916155725', '20260623_bugalert1', '2026062311292414001']),
    );
  });

  it('não confunde um hash SHA-256/MD5 entre crases com uma versão', () => {
    const log = [
      '| `20260916155725` | `c03d47ba1092d52f69f53f24c0fd4a4bda564df820c78a5bf3d36c8f349cab1d` |',
      '| `—` | `295937419d88bdce784aba42f37ef5e4` |',
    ].join('\n');
    const versions = extractRegisteredVersions(log);
    // só a versão real deve ser capturada — os dois hashes têm letras a-f
    // misturadas com dígitos e não batem no padrão \d{8,19}(_palavra)*.
    expect(versions).toEqual(new Set(['20260916155725']));
  });

  it('devolve conjunto vazio para um log sem nenhuma versão registrada', () => {
    expect(extractRegisteredVersions('# Log vazio\n\nsem tabelas ainda.')).toEqual(new Set());
  });
});

// ─── changedMigrationFilenames ──────────────────────────────────────────────

describe('changedMigrationFilenames', () => {
  it('filtra só .sql dentro de supabase/migrations/ e remove o prefixo do diretório', () => {
    const diff = [
      migrationPath('20260917120000_add_foo.sql'),
      'supabase/MIGRATIONS_SYNC_LOG.md',
      'src/App.tsx',
      migrationPath('README.md'),
      '',
    ].join('\n');
    expect(changedMigrationFilenames(diff)).toEqual(['20260917120000_add_foo.sql']);
  });

  it('devolve array vazio para diff vazio', () => {
    expect(changedMigrationFilenames('')).toEqual([]);
  });
});

describe('addedOrRenamedMigrationFilenames', () => {
  it('trata migration renomeada para nova versão como adição lógica', () => {
    const diff = [
      `A\t${migrationPath('20261028100000_new.sql')}`,
      `R078\t${migrationPath('20261027200000_old.sql')}\t${migrationPath('20261027195959_replacement.sql')}`,
      `M\t${migrationPath('20261027180000_existing.sql')}`,
      `D\t${migrationPath('20261027170000_removed.sql')}`,
    ].join('\n');

    expect(addedOrRenamedMigrationFilenames(diff)).toEqual([
      '20261028100000_new.sql',
      '20261027195959_replacement.sql',
    ]);
  });
});

// ─── evaluateSyncLogGate ─────────────────────────────────────────────────────

describe('evaluateSyncLogGate', () => {
  it('FALHA quando um arquivo de migration alterado não tem versão registrada no log', () => {
    const result = evaluateSyncLogGate({
      changedFilenames: ['20260917120000_add_foo.sql'],
      logContent: '| `20260916155725` | ... |',
    });
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual([
      { filename: '20260917120000_add_foo.sql', version: '20260917120000', reason: 'version_not_registered' },
    ]);
  });

  it('PASSA quando a versão do arquivo alterado está registrada no log', () => {
    const result = evaluateSyncLogGate({
      changedFilenames: ['20260916155725_catalog_stats.sql'],
      logContent: '| `20260916155725` | `catalog_stats_price_range_top_colors_materials` | ... |',
    });
    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it('sinaliza version_unparseable para um nome de arquivo sem prefixo numérico', () => {
    const result = evaluateSyncLogGate({
      changedFilenames: ['sem_prefixo_numerico.sql'],
      logContent: '| `20260916155725` | ... |',
    });
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual([
      { filename: 'sem_prefixo_numerico.sql', version: null, reason: 'version_unparseable' },
    ]);
  });

  it('avalia múltiplos arquivos independentemente (mistura de presente/ausente)', () => {
    const result = evaluateSyncLogGate({
      changedFilenames: ['20260916155725_a.sql', '20260917000000_b.sql'],
      logContent: '| `20260916155725` | ... |',
    });
    expect(result.ok).toBe(false);
    expect(result.checkedCount).toBe(2);
    expect(result.missing).toHaveLength(1);
    expect(result.missing[0].version).toBe('20260917000000');
  });

  it('aceita recibo pendente para migration nova renomeada, mas não para migration só modificada', () => {
    const version = '20261027195959';
    const filename = `${version}_supplier_stricker_rls_deny_all.sql`;
    const logContent = `| \`${version}\` | hash | — | origem | E15 | previsto | pendente — aplicar via workflow E15 |`;

    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [filename],
      logContent,
    }).ok).toBe(true);

    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      logContent,
    })).toMatchObject({
      ok: false,
      missing: [{ filename, version, reason: 'pendente_sem_adicao_no_pr' }],
    });
  });
});

// ─── E75b: diff que só acrescenta comentário ─────────────────────────────────

/**
 * A exceção existe para um impasse real: migration que está no repo há meses,
 * nunca foi aplicada, e precisa receber o cabeçalho `-- Rollback:` que
 * preflight-migration-apply.mjs exige. Sem a exceção, o recibo correto
 * ("pendente") é recusado e a migration fica travada entre dois gates.
 * Estes casos garantem que a porta não abre para mais nada: qualquer linha
 * executável acrescentada, ou qualquer linha removida, derruba a condição.
 */
describe('isCommentOnlyAddition', () => {
  it('aceita o acréscimo de uma linha de cabeçalho de rollback', () => {
    const patch = [
      '--- a/supabase/migrations/20260916200000_e17_revoke_public_fn_super_filtro.sql',
      '+++ b/supabase/migrations/20260916200000_e17_revoke_public_fn_super_filtro.sql',
      '@@ -24,0 +25 @@',
      '+-- Rollback: supabase/rollbacks/20260916200000_rollback.sql',
    ].join('\n');
    expect(isCommentOnlyAddition(patch)).toBe(true);
  });

  it('aceita comentário com linha em branco, inclusive comentário indentado', () => {
    const patch = ['@@ -1,0 +2,3 @@', '+', '+  -- nota de contexto', '+-- Rollback: x.sql'].join('\n');
    expect(isCommentOnlyAddition(patch)).toBe(true);
  });

  it('recusa quando acrescenta SQL executável junto do comentário', () => {
    const patch = [
      '@@ -24,0 +25,2 @@',
      '+-- Rollback: supabase/rollbacks/20260916200000_rollback.sql',
      '+GRANT EXECUTE ON FUNCTION public.fn_super_filtro() TO PUBLIC;',
    ].join('\n');
    expect(isCommentOnlyAddition(patch)).toBe(false);
  });

  it('recusa quando remove qualquer linha (reescrita disfarçada de comentário)', () => {
    const patch = ['@@ -10 +10 @@', '-REVOKE EXECUTE ON FUNCTION public.f() FROM PUBLIC;', '+-- REVOKE removido'].join('\n');
    expect(isCommentOnlyAddition(patch)).toBe(false);
  });

  it('recusa patch vazio ou entrada não-string — ausência de diff não é prova', () => {
    expect(isCommentOnlyAddition('')).toBe(false);
    expect(isCommentOnlyAddition('   ')).toBe(false);
    expect(isCommentOnlyAddition(null)).toBe(false);
    expect(isCommentOnlyAddition(undefined)).toBe(false);
    expect(isCommentOnlyAddition(42)).toBe(false);
  });

  it('recusa patch que só tem cabeçalho, sem nenhuma linha acrescentada', () => {
    const patch = ['--- a/x.sql', '+++ b/x.sql', '@@ -1 +1 @@'].join('\n');
    expect(isCommentOnlyAddition(patch)).toBe(false);
  });

  it('não confunde o cabeçalho "+++" do próprio diff com linha acrescentada', () => {
    const patch = ['--- a/x.sql', '+++ b/x.sql'].join('\n');
    expect(isCommentOnlyAddition(patch)).toBe(false);
  });
});

// ─── E75c: diff que não acrescenta linha executável ─────────────────────────

describe('isNonExecutableChange', () => {
  const header = [
    `--- a/${migrationPath('20270103110000_x.sql')}`,
    `+++ b/${migrationPath('20270103110000_x.sql')}`,
  ];

  it('aceita acréscimo de só comentário e linha em branco', () => {
    expect(isNonExecutableChange([...header, '@@ -0,0 +1,2 @@', '+-- Rollback: x', '+'].join('\n'))).toBe(true);
  });

  it('recusa quando acrescenta SQL executável', () => {
    expect(isNonExecutableChange([...header, '@@ -1 +1 @@', '-set search_path = 1', '+grant select on public.x to authenticated;'].join('\n'))).toBe(false);
  });

  it('recusa troca de conteúdo executável', () => {
    expect(isNonExecutableChange([...header, '@@ -1 +1 @@', '-set search_path = 1', '+set search_path = 1, pg_temp'].join('\n'))).toBe(false);
  });

  it('recusa patch vazio ou inválido', () => {
    expect(isNonExecutableChange('')).toBe(false);
    expect(isNonExecutableChange('   ')).toBe(false);
    expect(isNonExecutableChange(null)).toBe(false);
  });
});

describe('isPgTempScriptChange (E75c)', () => {
  const header = [
    `--- a/${migrationPath('20270103110000_x.sql')}`,
    `+++ b/${migrationPath('20270103110000_x.sql')}`,
  ];

  it('aceita troca de SET search_path para incluir pg_temp', () => {
    expect(isPgTempScriptChange([...header, '@@ -27 +27 @@', "-set search_path = ''", "+set search_path = '', pg_temp"].join('\n'))).toBe(true);
  });

  it('aceita search_path sem aspas com pg_temp no fim', () => {
    expect(isPgTempScriptChange([...header, '@@ -63 +64 @@', '-SET search_path = pg_catalog, public', '+SET search_path = pg_catalog, public, pg_temp'].join('\n'))).toBe(true);
  });

  it('recusa quando acrescenta SQL executável junto', () => {
    expect(isPgTempScriptChange([...header, '-set search_path = 1', "+set search_path = '', pg_temp", '+grant select on public.x to authenticated;'].join('\n'))).toBe(false);
  });

  it('recusa pg_temp que não é o último elemento ou vem separado por outro comando', () => {
    expect(isPgTempScriptChange([...header, "-set search_path = ''", "+set search_path = 'public', pg_temp, anon"].join('\n'))).toBe(false);
    expect(isPgTempScriptChange([...header, "-set search_path = ''", "+set search_path = '', pg_temp; grant select on x to anon"].join('\n'))).toBe(false);
  });

  it('recusa patch que só remove linha de search_path sem acrescentar pg_temp', () => {
    expect(isPgTempScriptChange([...header, "@@ -27 +27 @@", "-set search_path = ''"].join('\n'))).toBe(false);
  });
});

describe('evaluateSyncLogGate com nonExecutableFilenames (E75c)', () => {
  const version = '20270103110000';
  const filename = `${version}_envio_orcamento_com_cadencia.sql`;
  const pending = `| \`${version}\` | hash | pendente — aplicar via db-apply-migration.yml |`;

  it('aceita recibo pendente quando o diff não acrescenta linha executável', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      nonExecutableFilenames: [filename],
      logContent: pending,
    }).ok).toBe(true);
  });

  it('segue recusando quando a migration não está na lista', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      nonExecutableFilenames: ['outra_migration.sql'],
      logContent: pending,
    })).toMatchObject({
      ok: false,
      missing: [{ filename, version, reason: 'pendente_sem_adicao_no_pr' }],
    });
  });

  it('mantém o recibo de migration já aplicada válido', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      nonExecutableFilenames: [filename],
      logContent: `| \`${version}\` | hash | aplicada em 2027-01-01 |`,
    }).ok).toBe(true);
  });
});

describe('evaluateSyncLogGate com commentOnlyFilenames (E75b)', () => {
  const version = '20260916200000';
  const filename = `${version}_e17_revoke_public_fn_super_filtro.sql`;
  const logContent = `| \`${version}\` | hash | pendente — aplicar via db-apply-migration.yml |`;

  it('aceita recibo pendente quando o diff da migration só acrescenta comentário', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      commentOnlyFilenames: [filename],
      logContent,
    }).ok).toBe(true);
  });

  it('segue recusando quando a migration não está na lista de comment-only', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      commentOnlyFilenames: ['outra_migration.sql'],
      logContent,
    })).toMatchObject({
      ok: false,
      missing: [{ filename, version, reason: 'pendente_sem_adicao_no_pr' }],
    });
  });

  it('não dispensa o recibo: versão ausente do log continua faltando mesmo sendo comment-only', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      commentOnlyFilenames: [filename],
      logContent: '| `20991231000000` | outra |',
    })).toMatchObject({
      ok: false,
      missing: [{ filename, version, reason: 'version_not_registered' }],
    });
  });

  it('o default de commentOnlyFilenames mantém o comportamento anterior do E75', () => {
    expect(evaluateSyncLogGate({
      changedFilenames: [filename],
      addedFilenames: [],
      logContent,
    }).ok).toBe(false);
  });
});

// ─── resolveBaseRef ──────────────────────────────────────────────────────────

describe('resolveBaseRef', () => {
  it('usa GITHUB_BASE_REF quando presente (evento pull_request em CI)', () => {
    expect(resolveBaseRef({ GITHUB_BASE_REF: 'main' })).toBe('main');
  });

  it('cai para "main" quando nenhuma env var de base está definida', () => {
    expect(resolveBaseRef({})).toBe('main');
  });
});

// ─── runCheck (fim-a-fim, diffOutput/logContent injetados — sem git real) ──

describe('runCheck', () => {
  it('FALHA (status failed) quando um .sql alterado não tem recibo no log', () => {
    const result = runCheck({
      diffOutput: `${migrationPath('20260917120000_add_foo.sql')}\n`,
      logContent: '| `20260916155725` | ... |',
    });
    expect(result.status).toBe(CHECK_RESULT_STATUS.FAILED);
    expect(result.summary).toContain('20260917120000_add_foo.sql');
    expect(result.details.missing).toHaveLength(1);
  });

  it('PASSA (status passed) quando todo .sql alterado tem recibo no log', () => {
    const result = runCheck({
      diffOutput: `${migrationPath('20260916155725_catalog_stats.sql')}\n`,
      logContent: '| `20260916155725` | `catalog_stats_price_range_top_colors_materials` | ... |',
    });
    expect(result.status).toBe(CHECK_RESULT_STATUS.PASSED);
    expect(result.details.changedCount).toBe(1);
  });

  it('PASSA (status passed) quando o diff não toca supabase/migrations/** — gate não se aplica', () => {
    const result = runCheck({
      diffOutput: 'src/App.tsx\nREADME.md\n',
      logContent: '| `20260916155725` | ... |',
    });
    expect(result.status).toBe(CHECK_RESULT_STATUS.PASSED);
    expect(result.details.changedCount).toBe(0);
  });

  it('INCONCLUSIVE quando MIGRATIONS_SYNC_LOG.md não existe no root informado', () => {
    const root = tempDir('promo-gifts-sync-log-gate-nolog-');
    const result = runCheck({ root, diffOutput: `${migrationPath('20260917120000_add_foo.sql')}\n` });
    expect(result.status).toBe(CHECK_RESULT_STATUS.INCONCLUSIVE);
  });

  it('INCONCLUSIVE quando o git diff não pode ser calculado (sem diffOutput injetado, sem repo git real utilizável)', () => {
    const root = tempDir('promo-gifts-sync-log-gate-nogit-');
    mkdirSync(join(root, 'supabase'));
    writeFileSync(join(root, 'supabase', 'MIGRATIONS_SYNC_LOG.md'), '| `20260916155725` | ... |', 'utf8');

    // root não é um repositório git (nem tem origin/main nem HEAD~1) → todos
    // os 3 candidatos de `git diff` falham → inconclusive, não passed/failed.
    const result = runCheck({ root, env: {} });
    expect(result.status).toBe(CHECK_RESULT_STATUS.INCONCLUSIVE);
  });

  it('lê o log real e confirma que versão E48 tem recibo (smoke test de integração)', () => {
    // Usa o repo real (cwd do processo de teste) como root, e injeta só o
    // diff — confirma que runCheck lê supabase/MIGRATIONS_SYNC_LOG.md de
    // verdade e que a versão do "último recibo" documentado (E48) está
    // registrada nele. Com countVersionOccurrences corrigido (conta por seção,
    // não globalmente), versões que aparecem em múltiplas seções legítimas (ex:
    // tabela principal E48 + tabela E15) não são mais detectadas como duplicatas
    // → resultado deve ser 'passed' sem duplicatas.
    const result = runCheck({
      diffOutput: `${migrationPath('20260916155725_catalog_stats_price_range_top_colors_materials.sql')}\n`,
    });
    expect(result.status).toBe(CHECK_RESULT_STATUS.PASSED);
    expect(result.details?.duplicates ?? []).toHaveLength(0);
    const missingVersions = (result.details?.missing ?? []).map((m) => m.version);
    expect(missingVersions).not.toContain('20260916155725');
  });
});
