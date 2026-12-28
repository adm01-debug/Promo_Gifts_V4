#!/usr/bin/env node
/**
 * preflight-migration-apply.mjs
 *
 * PLANO_DBA E15 — checagem somente-leitura usada por
 * `.github/workflows/db-apply-migration.yml` antes (job `preflight`) e depois
 * (job `post-check`, com `--expect-applied`) de aplicar uma migration única.
 * Não aplica DDL nenhuma — só decide se é seguro prosseguir.
 *
 * Verificações (modo padrão, pré-aplicação):
 *   1. Existe exatamente um arquivo `supabase/migrations/<version>_*.sql`
 *      (zero → falha; mais de um → falha, mesma classe de problema que E10).
 *   2. `version` ainda NÃO está em `supabase_migrations.schema_migrations`
 *      (live) — falha se já estiver (evita reaplicação/duplicidade).
 *   3. O arquivo tem cabeçalho de rollback lógico: uma linha `-- Rollback:`
 *      (case-insensitive) nas primeiras 40 linhas — exigência do checklist
 *      de E15 ("Rollback lógico obrigatório no cabeçalho do arquivo").
 *   4. DDL não-transacional (E63) — BLOQUEIA a menos que o cabeçalho declare
 *      opt-out explícito ("-- transaction: none" + "-- approved-by: <nome>"):
 *        - CREATE/DROP/REINDEX … CONCURRENTLY
 *        - BEGIN / COMMIT / ROLLBACK de topo (conflita com psql -1)
 *        - ALTER TYPE … ADD VALUE (não-transacional no PG)
 *      DROP sem IF EXISTS e VACUUM / ALTER SYSTEM bloqueiam sempre (sem opt-out).
 *   5. DDL não-transacional residual fica em `details.nonTransactionalDdl` para
 *      o job summary (mantido por compatibilidade; CONCURRENTLY agora bloqueia
 *      quando sem opt-out — ver item 4).
 *
 *   6. Reaplicação antiga (E194): BLOQUEIA a versão listada em
 *      scripts/migrations-superadas.json e a que regrava função, view, policy ou
 *      trigger que uma versão MAIS NOVA, já no ledger, também define — aplicar
 *      agora devolveria o corpo antigo. Só passa com o cabeçalho explícito
 *      `-- reaplica-sobre: <versões>` citando todas as versões mais novas.
 *
 * Com `--expect-applied` (modo pós-aplicação, chamado pelo job `post-check`):
 *   inverte a checagem 2 — falha se `version` NÃO estiver no ledger.
 *
 * Com `--repair-only` (job `preflight` quando `inputs.mode == 'repair-only'`):
 *   a checagem 2 exige que `version` JÁ ESTEJA no ledger (repair-only só
 *   registra uma migration que foi aplicada fora do workflow; "ainda não
 *   aplicada" é erro, não "já aplicada" — E015/E051. Antes desta flag, o
 *   preflight padrão bloqueava QUALQUER repair-only com "reaplicação
 *   bloqueada", inclusive o caso que o modo existe para tratar.)
 *
 * Uso:
 *   node scripts/preflight-migration-apply.mjs --version=<version> [--require-live] [--expect-applied|--repair-only]
 *
 * Exit codes: 0 (passed/static-pass), 1 (failed), 2 (inconclusive/erro).
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHECK_RESULT_STATUS,
  concludeCheck,
  maskUrl,
  shouldRequireLive,
} from './check-result-contract.mjs';
import { lexSql, stripSqlComments } from './lib/sql-transaction-guard.mjs';
import { querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase/migrations');
const ROLLBACKS_DIR = join(ROOT, 'supabase/rollbacks');
const SUPERADAS_PATH = join(ROOT, 'scripts/migrations-superadas.json');

const NON_TX_DDL = [
  /CREATE\s+INDEX\s+CONCURRENTLY/i,
  /DROP\s+INDEX\s+CONCURRENTLY/i,
  /REINDEX\s+.*CONCURRENTLY/i,
  /VACUUM\b/i,
  /ALTER\s+SYSTEM\b/i,
];

/** Padrões que bloqueiam APENAS quando não há opt-out `-- transaction: none`. */
const CONCURRENTLY_PATTERNS = [
  /\bCONCURRENTLY\b/i,
];
/**
 * `CONCURRENTLY` dentro de um literal nao executa — EXCETO quando o literal e o
 * comando passado a `EXECUTE` (plpgsql / `EXECUTE IMMEDIATE`, inclusive via
 * `format(...)`). Nesses casos o DDL roda de verdade e continua reprovado.
 */
const DYNAMIC_CONCURRENTLY_PATTERNS = [/\bEXECUTE\b[^;]{0,300}?CONCURRENTLY/i];
// `i`: `begin;`/`commit;` minúsculos também conflitam com psql -1. `END;` fica de fora de
// propósito (fecha bloco PL/pgSQL em qualquer corpo de função).
const TOP_LEVEL_TX_PATTERNS = [
  /^\s*(?:BEGIN|COMMIT|ROLLBACK|ABORT)(?:\s+(?:TRANSACTION|WORK))?\s*;/im,
  /^\s*START\s+TRANSACTION\b[^;]*;/im,
];
// Header promete: VACUUM e ALTER SYSTEM bloqueiam SEMPRE (não rodam em transação).
const ALWAYS_BLOCKING_NON_TX = [
  [/^\s*VACUUM\b/im, 'VACUUM detectado: não roda dentro de transação (psql -1). Execute fora da migration.'],
  [/^\s*ALTER\s+SYSTEM\b/im, 'ALTER SYSTEM detectado: não roda dentro de transação e não é permitido em migration.'],
];
const ALTER_TYPE_ADD_VALUE = /ALTER\s+TYPE\s+\S+\s+ADD\s+VALUE\b/i;

/** Padrões que bloqueiam SEMPRE (sem opt-out). */
// E97/Codex P2: lookahead inclui \s+ para cobrir múltiplos espaços entre keyword e IF EXISTS
const DROP_WITHOUT_IF_EXISTS = /DROP\s+(?:TABLE|VIEW|FUNCTION|PROCEDURE|SCHEMA|TYPE|SEQUENCE|POLICY)(?!\s+IF\s+EXISTS\b)/i;
// Exige o nome do objeto depois: "DROP INDEX CONCURRENTLY)" citado em uma mensagem não é comando.
const DROP_OTHER_WITHOUT_IF_EXISTS =
  /DROP\s+(?:MATERIALIZED\s+VIEW|TRIGGER|EXTENSION|INDEX(?:\s+CONCURRENTLY\b)?)(?!\s+IF\s+EXISTS\b)(?!\s+CONCURRENTLY\b)\s+["\w]/i;

/**
 * E061/E062: tabelas de produção conhecidas como grandes (>1M linhas).
 * CREATE INDEX sem CONCURRENTLY nessas tabelas bloqueia escrita por minutos.
 * A lista cresce à medida que novos casos são confirmados via pg_stat_user_tables.
 */
const KNOWN_LARGE_TABLES = [
  'stock_snapshots',    // 3.6M linhas (P200-E061)
  'order_items',        // alta cardinalidade histórica
  'products',           // catálogo principal
];

/** E061/E062: detecta CREATE INDEX sem CONCURRENTLY no SQL executável. */
export function detectCreateIndexWithoutConcurrently(sqlContent) {
  // Remove comments before analysis
  const executable = stripSqlComments(sqlContent);
  // Match: CREATE [UNIQUE] INDEX [IF NOT EXISTS] [name] ON [schema.]table
  const re = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?(\w+)?\s+ON\s+(?:\w+\.)?(\w+)/gi;
  const results = [];
  let m;
  while ((m = re.exec(executable)) !== null) {
    const fullMatch = m[0];
    const tableName = m[2] || '';
    const hasConcurrently = /CONCURRENTLY/i.test(fullMatch);
    if (!hasConcurrently) {
      results.push({ tableName, isLarge: KNOWN_LARGE_TABLES.includes(tableName.toLowerCase()) });
    }
  }
  return results;
}

const VERSION_RE = /^\d{6,19}(?:_[A-Za-z0-9]+)*$/;

/**
 * Lê as primeiras `headLines` linhas e extrai o opt-out de checagem transacional.
 * Para passar por `CONCURRENTLY`, `BEGIN/COMMIT`, `ALTER TYPE ADD VALUE`:
 *   -- transaction: none
 *   -- approved-by: <nome>
 * Ambas as linhas devem estar presentes no cabeçalho.
 */
export function parseOptOut(sqlContent, headLines = 40) {
  const lines = sqlContent.split('\n').slice(0, headLines);
  // A marca só vale como LINHA própria de comentário (`-- approved-by: nome`), nunca citada
  // no meio de um texto explicativo, e o nome não pode ser um marcador como `<nome>`.
  const transactionNone = lines.some((l) => /^\s*--\s*transaction\s*:\s*none\s*(?:$|\(|—|-\s)/i.test(l));
  // Considera todas as linhas de aprovação e fica com a primeira que traz um nome real:
  // começa com letra/dígito, sem `<…>`/aspas e não é marcador (todo, tbd, nome, fulano, xxx).
  const approvedBy =
    lines
      .filter((l) => /^\s*--\s*approved-by\s*:/i.test(l))
      .map((l) => (l.split(/approved-by\s*:/i)[1] || '').trim())
      .find((v) => /^[\p{L}\p{N}]/u.test(v) && !/[<>"'`]/.test(v) && !/^(todo|tbd|nome|name|fulano|x+|\.+|-+)$/i.test(v)) ?? null;
  return { transactionNone, approvedBy };
}

/**
 * Remove literais de string SQL (`'...'`, com escape `''`, e `$tag$...$tag$`)
 * preservando o restante do texto.
 *
 * Motivo: o gate de CONCURRENTLY roda sobre o SQL com comentarios removidos,
 * mas uma string literal continua visivel. Um `COMMENT ON VIEW ... IS
 * '... refresh CONCURRENTLY ...'` documentando o comportamento real bloqueava
 * a migration por engano — medido no run 45912213400 da
 * `20261126230000_doc_mv_product_compositions_refresh_concurrently.sql`.
 *
 * `CONCURRENTLY` so executa como comando, nunca de dentro de um literal, entao
 * remover literais nao abre buraco: `CREATE INDEX CONCURRENTLY` real continua
 * sendo acusado (coberto por teste).
 */
export function stripSqlStringLiterals(sql) {
  const text = String(sql);
  return lexSql(text)
    .map((t) => (t.type === 'string' || t.type === 'dollar' ? "''" : text.slice(t.start, t.end)))
    .join('');
}

/**
 * Detecta DDL que bloqueia a aplicação (E63).
 * Retorna um array de strings descrevendo cada problema.
 *
 * `hasTransactionNoneOptOut` — true quando o cabeçalho declara
 * `-- transaction: none` + `-- approved-by:`. Quando verdadeiro, suprime
 * os checks de CONCURRENTLY, BEGIN/COMMIT/ROLLBACK e ALTER TYPE ADD VALUE.
 * DROP sem IF EXISTS bloqueia mesmo com opt-out.
 */
export function detectBlockingDdl(sqlContent, { hasTransactionNoneOptOut = false } = {}) {
  const blocking = [];
  // Strip single-line e block SQL comments — mesmo tratamento das demais
  // detecções (detectCreateIndexWithoutConcurrently, detectSecurityDefiner...,
  // detectExtensionWithoutSchema), senão um `/* ... DROP TABLE x; ... */`
  // documentando histórico (sem IF EXISTS) bloqueia a migration por engano.
  const executable = stripSqlComments(sqlContent);
  // Literais de string nao executam nada: um CONCURRENTLY dentro de COMMENT
  // documental nao e DDL nao-transacional (ver stripSqlStringLiterals).
  const executableNoStrings = stripSqlStringLiterals(executable);

  if (!hasTransactionNoneOptOut) {
    if (
      CONCURRENTLY_PATTERNS.some((re) => re.test(executableNoStrings)) ||
      DYNAMIC_CONCURRENTLY_PATTERNS.some((re) => re.test(executable))
    ) {
      blocking.push(
        'CONCURRENTLY detectado: não é transacional e conflita com psql -1. ' +
        'Adicione "-- transaction: none" + "-- approved-by:" no cabeçalho para opt-out.',
      );
    }
    if (TOP_LEVEL_TX_PATTERNS.some((re) => re.test(executable))) {
      blocking.push(
        'BEGIN/COMMIT/ROLLBACK de topo detectado: conflita com psql -1 (-1 = transação única). ' +
        'Adicione "-- transaction: none" + "-- approved-by:" no cabeçalho para opt-out.',
      );
    }
    if (ALTER_TYPE_ADD_VALUE.test(executable)) {
      blocking.push(
        'ALTER TYPE … ADD VALUE detectado: não é transacional no PG. ' +
        'Adicione "-- transaction: none" + "-- approved-by:" no cabeçalho para opt-out.',
      );
    }
  }

  if (DROP_WITHOUT_IF_EXISTS.test(executable) || DROP_OTHER_WITHOUT_IF_EXISTS.test(executable)) {
    blocking.push(
      'DROP sem IF EXISTS detectado: use DROP … IF EXISTS para evitar erro se o objeto não existir.',
    );
  }
  for (const [re, message] of ALWAYS_BLOCKING_NON_TX) {
    if (re.test(executable)) blocking.push(message);
  }

  return blocking;
}

const argv = process.argv.slice(2);
const REQUIRE_LIVE = shouldRequireLive(argv);
const EXPECT_APPLIED = argv.includes('--expect-applied');
const REPAIR_ONLY = argv.includes('--repair-only');
const versionArg = argv.find((a) => a.startsWith('--version='));
const VERSION = versionArg ? versionArg.slice('--version='.length) : null;

/** Lista, dentro de `dir`, os arquivos `.sql` cujo nome começa com `<version>_` (exclui `_rollback.sql` — E058). */
export function findMigrationFiles(version, dir = MIGRATIONS_DIR) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.startsWith(`${version}_`) && f.endsWith('.sql') && !f.endsWith('_rollback.sql'))
    .sort();
}

/** Retorna o nome do arquivo `<version>_rollback.sql` se existir em `dir` ou em `supabase/rollbacks/`, ou `null`. */
export function findRollbackFile(version, dir = MIGRATIONS_DIR) {
  const name = `${version}_rollback.sql`;
  if (existsSync(dir) && existsSync(join(dir, name))) return name;
  // E058: rollbacks migrados para supabase/rollbacks/ para evitar prefixo duplicado
  if (existsSync(ROLLBACKS_DIR) && existsSync(join(ROLLBACKS_DIR, name))) return name;
  return null;
}

/** `true` se houver uma linha `-- Rollback:` (case-insensitive) nas primeiras `headLines` linhas. */
export function hasRollbackHeader(sqlContent, headLines = 40) {
  const lines = sqlContent.split('\n').slice(0, headLines);
  return lines.some((l) => /--\s*rollback\s*:/i.test(l));
}

/** Padrões de DDL não-transacional encontrados no conteúdo (para aviso, não bloqueio). */
export function detectNonTransactionalDdl(sqlContent) {
  return NON_TX_DDL.filter((re) => re.test(sqlContent)).map((re) => re.source);
}

/**
 * E066: detecta funções com SECURITY DEFINER sem pg_temp no SET search_path.
 * Retorna array de nomes de funções problemáticas.
 */
/**
 * Cabeçalho + cauda (atributos) de cada CREATE FUNCTION/PROCEDURE: o comando vai até o primeiro
 * `;` fora de texto e de corpo, e o corpo (`$tag$…$tag$` ou `AS '…'`) sai. O que vem DEPOIS
 * dele até o `;` conta (`$$ LANGUAGE plpgsql SECURITY DEFINER SET …`). Corpos e textos são
 * examinados de novo, para pegar função criada por `DO`/`EXECUTE`.
 */
function functionAttributeBlocks(executable) {
  const tokens = lexSql(executable);
  // Mesma largura do original: o que está dentro de texto, nome entre aspas ou corpo vira espaço.
  const mask = tokens
    .map((t) => (t.type === 'code' ? executable.slice(t.start, t.end) : ' '.repeat(t.end - t.start)))
    .join('');
  const blocks = [];
  const re = /CREATE\s+(?:OR\s+REPLACE\s+)?(?:FUNCTION|PROCEDURE)\b/gi;
  let m;
  while ((m = re.exec(mask)) !== null) {
    const name = /^\s*((?:"[^"]*"|\w+)(?:\s*\.\s*(?:"[^"]*"|\w+))?)\s*\(/.exec(
      executable.slice(m.index + m[0].length),
    );
    if (!name) continue;
    const semi = mask.indexOf(';', m.index);
    const end = semi === -1 ? executable.length : semi;
    let attrs = '';
    for (const t of tokens) {
      if (t.end <= m.index || t.start >= end || t.type === 'dollar') continue;
      // `AS 'corpo'` é corpo; os demais textos são valores de atributo (`SET search_path = 'x'`).
      if (t.type === 'string' && /\bAS\s*$/i.test(attrs)) continue;
      attrs += executable.slice(Math.max(t.start, m.index), Math.min(t.end, end));
    }
    blocks.push({ name: name[1], attrs });
  }
  for (const t of tokens) {
    if (t.type !== 'dollar' && t.type !== 'string') continue;
    const inner =
      t.type === 'dollar'
        ? executable.slice(t.start + t.tag.length, t.end - t.tag.length)
        : executable.slice(t.start + 1, t.end - 1).replaceAll("''", "'");
    if (/CREATE\s+(?:OR\s+REPLACE\s+)?(?:FUNCTION|PROCEDURE)\b/i.test(inner)) {
      blocks.push(...functionAttributeBlocks(stripSqlComments(inner)));
    }
  }
  return blocks;
}

/**
 * E066: detecta funções com SECURITY DEFINER sem pg_temp no SET search_path.
 * Retorna array de nomes de funções problemáticas.
 */
export function detectSecurityDefinerWithoutPgTemp(sqlContent) {
  const executable = stripSqlComments(sqlContent);
  const results = [];
  for (const { name, attrs } of functionAttributeBlocks(executable)) {
    if (!/SECURITY\s+DEFINER/i.test(attrs)) continue;
    // pg_temp só vale dentro do valor do SET search_path (não no corpo da função)
    const setPathMatch = /SET\s+"?search_path"?\s*(?:=|TO\b)([\s\S]*?)(?=\b(?:AS|LANGUAGE|SECURITY|STABLE|VOLATILE|IMMUTABLE|SET|COST|ROWS|PARALLEL|STRICT|RETURNS|CALLED|LEAKPROOF)\b|\$(?:[A-Za-z_]\w*)?\$|;|$)/i.exec(attrs);
    if (!setPathMatch || !/pg_temp/i.test(setPathMatch[1])) results.push(name);
  }
  return results;
}

/**
 * E067: detecta CREATE EXTENSION sem WITH SCHEMA extensions.
 * Retorna array de nomes de extensões.
 */
export function detectExtensionWithoutSchema(sqlContent) {
  const executable = stripSqlComments(sqlContent);
  const results = [];
  // O nome é consumido inteiro (aspas incluídas) e a cauda do statement é checada à parte:
  // com lookahead negativo direto o regex fazia backtrack no nome ("pg_trg") e bloqueava
  // até `CREATE EXTENSION pg_trgm WITH SCHEMA extensions` (correto).
  const re = /CREATE\s+EXTENSION\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"([^"]+)"|(\w+))([^;]*)/gi;
  let m;
  while ((m = re.exec(executable)) !== null) {
    if (!/\bSCHEMA\s+(?:"extensions"|extensions(?![\w"$-]))/i.test(m[3])) {
      results.push(m[1] ?? m[2]);
    }
  }
  return results;
}

/** Padrões de comando destrutivo (E07x — sem número de erro fixo ainda atribuído). */
const DESTRUCTIVE_PATTERNS = [
  { kind: 'DROP TABLE', re: /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?/gi },
  {
    kind: 'DROP COLUMN',
    re: /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?\s+DROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?"?(\w+)"?/gi,
  },
  { kind: 'TRUNCATE', re: /TRUNCATE\s+(?:TABLE\s+)?(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?/gi },
  {
    kind: 'ALTER COLUMN TYPE',
    re: /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?\s+ALTER\s+COLUMN\s+"?\w+"?\s+(?:SET\s+DATA\s+)?TYPE\b/gi,
  },
];

/** Tabela de backup criada no mesmo arquivo — convenções já em uso no repo: `_backup_*`, `_bkp_*`, `*_bkp_<data>`. */
const BACKUP_TABLE_RE = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(?:\w+"?\.)?"?\w*(?:backup|bkp)\w*"?/i;

/**
 * Opt-out de backup, mesmo padrão de `parseOptOut` (transaction/approved-by):
 * `-- destructive: no-backup-needed` + `-- justification: <motivo>`, ambas no
 * cabeçalho (primeiras `headLines` linhas).
 */
function parseDestructiveOptOut(sqlContent, headLines = 40) {
  const lines = sqlContent.split('\n').slice(0, headLines);
  const noBackupNeeded = lines.some((l) => /^\s*--\s*destructive\s*:\s*no-backup-needed\s*(?:$|\(|—|-\s)/i.test(l));
  const justification = lines.some((l) => /^\s*--\s*justification\s*:\s*\S/.test(l));
  return noBackupNeeded && justification;
}

/**
 * Detecta DROP TABLE, DROP COLUMN, TRUNCATE, DELETE sem WHERE e ALTER COLUMN
 * ... TYPE (potencialmente com perda) sem uma tabela de backup criada no mesmo
 * arquivo nem o opt-out de cabeçalho. Retorna array de strings (uma por
 * comando destrutivo achado), vazio quando não há achado OU quando backup/
 * opt-out cobre o arquivo inteiro.
 *
 * Verificação por ARQUIVO, não por tabela: exigir que o backup cubra
 * exatamente a tabela destruída pediria casar o nome da tabela dentro do nome
 * da tabela de backup, frágil (abreviações, datas, sufixos). Uma migration
 * destrutiva sem NENHUM `CREATE TABLE` com "backup" ou "bkp" no nome, nem opt-out, já é o caso
 * que importa bloquear; refinar por tabela fica para quando houver um caso
 * real de arquivo com múltiplas destrutivas e backup parcial.
 */
export function detectDestructiveWithoutBackup(sqlContent) {
  const executable = stripSqlComments(sqlContent);
  const executableNoStrings = stripSqlStringLiterals(executable);

  const findings = [];
  for (const { kind, re } of DESTRUCTIVE_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(executableNoStrings)) !== null) {
      const table = kind === 'DROP COLUMN' ? `${m[1]}.${m[2]}` : m[1];
      findings.push(`${kind}: ${table}`);
    }
  }
  // DELETE sem WHERE — por statement (split por `;`), para não confundir um
  // DELETE sem WHERE com outro DELETE do mesmo arquivo que tem WHERE.
  for (const stmt of executableNoStrings.split(';')) {
    const del = /DELETE\s+FROM\s+(?:ONLY\s+)?(?:"?\w+"?\.)?"?(\w+)"?/i.exec(stmt);
    if (del && !/\bWHERE\b/i.test(stmt)) {
      findings.push(`DELETE sem WHERE: ${del[1]}`);
    }
  }

  if (findings.length === 0) return [];
  if (parseDestructiveOptOut(sqlContent) || BACKUP_TABLE_RE.test(executableNoStrings)) return [];

  return findings.map(
    (f) =>
      `Comando destrutivo sem backup nem opt-out: ${f}. Crie uma tabela de backup no mesmo arquivo ` +
      '(ex.: CREATE TABLE _backup_<tabela>_<data> AS SELECT * FROM <tabela>;) ou adicione no cabeçalho ' +
      '"-- destructive: no-backup-needed" + "-- justification: <motivo>".',
  );
}

/**
 * Função pura central — decide passed/failed a partir de fatos já coletados
 * (arquivos encontrados, conteúdo do arquivo, presença no ledger). Sem I/O,
 * testável por mutação (mesmo padrão de computeViolations em E22).
 */
export function evaluatePreflight({ version, files, sqlContent, isInLedger, expectApplied, repairOnly = false, rollbackExists = undefined }) {
  const problems = [];

  if (!VERSION_RE.test(version || '')) {
    problems.push(`versão "${version}" não bate com o formato esperado (\\d{6,19} + sufixos opcionais).`);
  }

  if (files.length === 0) {
    problems.push(`nenhum arquivo supabase/migrations/${version}_*.sql encontrado.`);
  } else if (files.length > 1) {
    problems.push(`${files.length} arquivos colidem no prefixo ${version}_ (ver E10): ${files.join(', ')}.`);
  }

  if (files.length === 1 && sqlContent != null && !hasRollbackHeader(sqlContent)) {
    problems.push('arquivo não tem cabeçalho de rollback lógico ("-- Rollback:" nas primeiras 40 linhas).');
  }

  // E063 — rollback como arquivo, não como comentário (migrations novas)
  if (files.length === 1 && sqlContent != null && !expectApplied) {
    const hasRollbackFile = rollbackExists !== undefined ? rollbackExists : !!findRollbackFile(version);
    if (!hasRollbackFile) {
      problems.push(
        `arquivo de rollback ${version}_rollback.sql não encontrado. ` +
        `Para migrations novas, crie supabase/rollbacks/${version}_rollback.sql com os comandos de reversão (E058: rollbacks vivem em supabase/rollbacks/, não em supabase/migrations/).`,
      );
    }
  }

  if (expectApplied) {
    if (!isInLedger) {
      problems.push(`version ${version} ainda NÃO aparece em supabase_migrations.schema_migrations após a aplicação.`);
    }
  } else if (repairOnly) {
    // E051/E015: repair-only só registra no ledger uma migration que já foi
    // aplicada fora do workflow. "Já está no ledger" é o caso esperado, não
    // um erro — o contrário (ainda não aplicada) é que bloqueia, pois não há
    // o que reconciliar.
    if (!isInLedger) {
      problems.push(
        `version ${version} NÃO está em supabase_migrations.schema_migrations — repair-only só registra ` +
        'uma migration que já foi aplicada fora do workflow. Use mode=apply se ela ainda não foi aplicada.',
      );
    }
  } else if (isInLedger) {
    problems.push(`version ${version} já está em supabase_migrations.schema_migrations — reaplicação bloqueada.`);
  }

  const nonTransactionalDdl = files.length === 1 && sqlContent != null ? detectNonTransactionalDdl(sqlContent) : [];
  const warnings = [];

  // E63 — checagem de DDL bloqueante (nova)
  if (files.length === 1 && sqlContent != null) {
    const optOut = parseOptOut(sqlContent);
    const hasTransactionNoneOptOut = optOut.transactionNone && optOut.approvedBy !== null;
    if (optOut.transactionNone && !hasTransactionNoneOptOut) {
      problems.push(
        '"-- transaction: none" sem "-- approved-by: <nome>" no cabeçalho: sem transação um erro no ' +
        'meio deixa a migration pela metade. Informe quem aprovou ou remova o opt-out.',
      );
    }
    const blockingDdl = detectBlockingDdl(sqlContent, { hasTransactionNoneOptOut });
    problems.push(...blockingDdl);

    // E061/E062 — CREATE INDEX sem CONCURRENTLY
    const indexesWithoutConcurrently = detectCreateIndexWithoutConcurrently(sqlContent);
    for (const { tableName, isLarge } of indexesWithoutConcurrently) {
      if (isLarge) {
        // E061: tabela grande conhecida — BLOQUEIA
        problems.push(
          `CREATE INDEX sem CONCURRENTLY em tabela grande "${tableName}": ` +
          'bloqueia escrita por toda a duração da criação do índice. ' +
          'Use CREATE INDEX CONCURRENTLY com "-- transaction: none" + "-- approved-by:" no cabeçalho.',
        );
      } else {
        // E062: qualquer outra tabela — AVISO (não bloqueia)
        warnings.push(
          `CREATE INDEX sem CONCURRENTLY em "${tableName || '(tabela desconhecida)'}" ` +
          '— considere CONCURRENTLY para tabelas grandes (>1M linhas), com "-- transaction: none".',
        );
      }
    }

    // E066 — SECURITY DEFINER sem pg_temp no search_path
    const secdefIssues = detectSecurityDefinerWithoutPgTemp(sqlContent);
    for (const fn of secdefIssues) {
      problems.push(
        `SECURITY DEFINER sem "pg_temp" no SET search_path em função "${fn}": ` +
        'vulnerável a shadowing por objetos em pg_temp. ' +
        'Adicione SET search_path = pg_catalog, pg_temp (ou inclua pg_temp explicitamente).',
      );
    }

    // E067 — CREATE EXTENSION sem WITH SCHEMA extensions
    const extIssues = detectExtensionWithoutSchema(sqlContent);
    for (const ext of extIssues) {
      problems.push(
        `CREATE EXTENSION "${ext}" sem WITH SCHEMA extensions: ` +
        'instala objetos no schema default (lint 0014 extension_in_public). ' +
        'Use CREATE EXTENSION IF NOT EXISTS "' + ext + '" WITH SCHEMA extensions;',
      );
    }

    // Comando destrutivo (DROP TABLE/COLUMN, TRUNCATE, DELETE sem WHERE, ALTER
    // COLUMN TYPE) sem backup nem opt-out — bloqueia.
    problems.push(...detectDestructiveWithoutBackup(sqlContent));
  }

  return {
    ok: problems.length === 0,
    problems,
    warnings,
    nonTransactionalDdl,
  };
}

const OBJETOS_REGRAVAVEIS = [
  ['função', /\b(?:CREATE\s+(?:OR\s+REPLACE\s+)?|DROP\s+)(?:FUNCTION|PROCEDURE)\s+(?:IF\s+EXISTS\s+)?([\w".]+)\s*\(/gi],
  ['view', /\b(?:CREATE\s+(?:OR\s+REPLACE\s+)?|DROP\s+)(?:MATERIALIZED\s+)?VIEW\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?([\w".]+)/gi],
  ['policy', /\bCREATE\s+POLICY\s+("[^"]+"|\w+)\s+ON\s+([\w".]+)/gi],
  ['trigger', /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+("[^"]+"|\w+)[\s\S]*?\bON\s+([\w".]+)/gi],
];

/** Função, view, policy e trigger que o SQL (re)define, como `tipo nome[@tabela]`. */
export function extractReplaceableObjects(sqlContent) {
  const semComentario = stripSqlComments(sqlContent);
  const nome = (s) => {
    const limpo = s.replace(/"/g, '').toLowerCase();
    return limpo.includes('.') ? limpo : `public.${limpo}`;
  };
  const achados = new Set();
  for (const [tipo, re] of OBJETOS_REGRAVAVEIS) {
    for (const m of semComentario.matchAll(re)) {
      achados.add(m[2] ? `${tipo} ${m[1].replace(/"/g, '')}@${nome(m[2])}` : `${tipo} ${nome(m[1])}`);
    }
  }
  return achados;
}

/**
 * E194: problemas de reaplicação antiga. `newerApplied` = versões do ledger maiores
 * que `version`, cada uma com o SQL do seu arquivo.
 */
export function detectOldReapply({ version, sqlContent, newerApplied = [], superadas = {} }) {
  const registro = superadas[version];
  if (registro) {
    return [`versão ${version} está superada por ${registro.por.join(', ')}: ${registro.motivo}`];
  }
  const meus = extractReplaceableObjects(sqlContent);
  const cabecalho = sqlContent.split('\n').slice(0, 40).join('\n');
  const reconhecidas = new Set(
    (cabecalho.match(/^\s*--\s*reaplica-sobre\s*:\s*(.+)$/im)?.[1] ?? '').match(/\d{14}/g) ?? [],
  );
  const problemas = [];
  for (const nova of newerApplied) {
    if (reconhecidas.has(nova.version)) continue;
    const comuns = [...extractReplaceableObjects(nova.sqlContent)].filter((o) => meus.has(o));
    if (comuns.length > 0) {
      problemas.push(
        `reaplicação antiga: ${version} regrava ${comuns.join(', ')}, já definido pela versão mais nova ` +
        `${nova.version}, aplicada. Renumere com o corpo atual ou declare "-- reaplica-sobre: ${nova.version}".`,
      );
    }
  }
  return problemas;
}

/** Lê do disco o SQL das versões informadas que tenham arquivo local. */
export function loadMigrationsByVersion(versions, dir = MIGRATIONS_DIR) {
  return versions.flatMap((version) =>
    findMigrationFiles(version, dir).map((f) => ({
      version,
      sqlContent: readFileSync(join(dir, f), 'utf8'),
    })),
  );
}

async function fetchNewerApplied(version) {
  const escaped = version.replace(/'/g, "''");
  return querySupabaseReadOnly(
    `SELECT version FROM supabase_migrations.schema_migrations WHERE version ~ '^[0-9]{14}$' AND version > '${escaped}' ORDER BY version;`,
  );
}

async function fetchLedgerHasVersion(version) {
  const escaped = version.replace(/'/g, "''");
  return querySupabaseReadOnly(
    `SELECT version FROM supabase_migrations.schema_migrations WHERE version = '${escaped}';`,
  );
}

async function main() {
  if (!VERSION) {
    process.stderr.write('[preflight-migration-apply] erro: --version=<version> é obrigatório.\n');
    process.exit(2);
    return;
  }

  const files = findMigrationFiles(VERSION);
  const sqlContent =
    files.length === 1 ? readFileSync(join(MIGRATIONS_DIR, files[0]), 'utf8') : null;

  const live = await fetchLedgerHasVersion(VERSION);
  const maskedUrl = live.target ? maskUrl(live.target) : undefined;

  if (live.kind !== 'live') {
    const status =
      live.kind === 'missing-config'
        ? REQUIRE_LIVE
          ? CHECK_RESULT_STATUS.INCONCLUSIVE
          : CHECK_RESULT_STATUS.STATIC_PASS
        : CHECK_RESULT_STATUS.INCONCLUSIVE;
    return concludeCheck({
      check: 'preflight-migration-apply',
      status,
      summary:
        live.kind === 'missing-config'
          ? 'sem SUPABASE_ACCESS_TOKEN/SUPABASE_PROJECT_REF; checagem do ledger não pôde rodar ao vivo'
          : `Management API indisponível para consulta live (${live.kind})`,
      details: { version: VERSION, reason: live.kind, maskedUrl },
    });
  }

  const isInLedger = live.rows.length > 0;
  const result = evaluatePreflight({
    version: VERSION,
    files,
    sqlContent,
    isInLedger,
    expectApplied: EXPECT_APPLIED,
    repairOnly: REPAIR_ONLY,
  });

  if (!EXPECT_APPLIED && !REPAIR_ONLY && sqlContent != null) {
    const newer = await fetchNewerApplied(VERSION);
    if (newer.kind !== 'live') {
      return concludeCheck({
        check: 'preflight-migration-apply',
        status: CHECK_RESULT_STATUS.INCONCLUSIVE,
        summary: `não foi possível listar as versões mais novas do ledger (${newer.kind})`,
        details: { version: VERSION, reason: newer.kind, maskedUrl },
      });
    }
    const antigos = detectOldReapply({
      version: VERSION,
      sqlContent,
      newerApplied: loadMigrationsByVersion(newer.rows.map((r) => r.version)),
      superadas: JSON.parse(readFileSync(SUPERADAS_PATH, 'utf8')).versoes,
    });
    result.problems.push(...antigos);
    result.ok = result.problems.length === 0;
  }

  const details = {
    version: VERSION,
    files,
    isInLedger,
    nonTransactionalDdl: result.nonTransactionalDdl,
    warnings: result.warnings,
    expectApplied: EXPECT_APPLIED,
    repairOnly: REPAIR_ONLY,
  };

  if (!result.ok) {
    return concludeCheck({
      check: 'preflight-migration-apply',
      status: CHECK_RESULT_STATUS.FAILED,
      summary: `${result.problems.length} problema(s): ${result.problems.join(' | ')}`,
      details,
    });
  }

  const warnSuffix = result.warnings.length
    ? ` — aviso(s): ${result.warnings.join(' | ')}`
    : '';

  return concludeCheck({
    check: 'preflight-migration-apply',
    status: CHECK_RESULT_STATUS.PASSED,
    summary: EXPECT_APPLIED
      ? `version ${VERSION} confirmada no ledger pós-aplicação.`
      : `version ${VERSION} pronta para aplicação (arquivo único, rollback documentado, ainda não no ledger)${
          result.nonTransactionalDdl.length ? ` — aviso: DDL não-transacional detectada (${result.nonTransactionalDdl.join(', ')})` : ''
        }${warnSuffix}.`,
    details,
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((e) => {
    process.stderr.write(`[preflight-migration-apply] erro: ${e.stack || e.message}\n`);
    process.exit(2);
  });
}
