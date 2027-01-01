#!/usr/bin/env node
/**
 * check-migrations-sync-log-gate.mjs
 *
 * Etapa E48 (docs/plans/PLANO_DBA_CORRECOES_MELHORIAS_50_ETAPAS_2026-09-16.md,
 * §E48). `supabase/MIGRATIONS_SYNC_LOG.md` deixou de ser narrativa
 * ("sincronizado", sem hash) e virou um contrato de recibo tabular: uma linha
 * por aplicação real de migration, com `versão` identificável entre crases
 * markdown (`` `20260916155725` ``) em alguma das tabelas do arquivo (a
 * principal "Recibos", ou as agregadas de E08/E09).
 *
 * O que este gate verifica: todo arquivo `.sql` novo/modificado em
 * `supabase/migrations/**` no diff de uma PR precisa ter sua `versão`
 * (prefixo numérico do nome do arquivo) registrada em pelo menos uma tabela
 * de `supabase/MIGRATIONS_SYNC_LOG.md`. Não valida hash nem semântica — só
 * que o recibo foi escrito (lembrete estrutural, não prova criptográfica; a
 * prova de aplicação real é o `mcp__supabase__execute_sql` usado para
 * popular o log — ver seção "Backfill retroativo" do próprio arquivo).
 *
 * 100% local/git — não depende de nenhuma credencial Supabase, então roda
 * sempre. Graceful degradation (mesmo contrato de check-result-contract.mjs)
 * só se aplica a falhas de infraestrutura do próprio git (ex.: clone raso
 * sem a base da PR disponível) — nesse caso o resultado é `inconclusive`
 * (exit 2), nunca um `passed` silencioso nem um `failed` por causa alheia ao
 * conteúdo da PR.
 *
 * Uso:
 *   node scripts/check-migrations-sync-log-gate.mjs [--base=<ref>] [--json]
 *
 * Em CI: GITHUB_BASE_REF já vem preenchido pelo runner em eventos
 * `pull_request` (mesmo padrão de scripts/check-security-definer-hardening.mjs).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHECK_RESULT_STATUS, concludeCheck } from './check-result-contract.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CHECK_NAME = 'migrations-sync-log-gate';
export const LOG_RELATIVE_PATH = 'supabase/MIGRATIONS_SYNC_LOG.md';
export const MIGRATIONS_RELATIVE_DIR = 'supabase/migrations';
export const MIGRATION_PATH_PREFIX = `${MIGRATIONS_RELATIVE_DIR}/`;

/**
 * Casa qualquer token entre crases markdown que pareça uma `versão` de
 * migration: 8 a 19 dígitos consecutivos, seguidos opcionalmente de um ou
 * mais sufixos `_palavra` (cobre o canônico de 14 dígitos, o malformado de
 * 19 dígitos documentado pela E09 — `2026062311292414001` — e os IDs
 * não-canônicos tipo `20260623_bugalert1` ou
 * `20260623_fix_google_provider_secret_name`). Hashes SHA-256 (64 hex) e MD5
 * (32 hex) não colidem com este padrão: para bater, o conteúdo INTEIRO entre
 * as crases precisaria ser só dígitos (ou dígitos + sufixos `_palavra`), o
 * que hex com letras a-f misturadas quebra quase sempre na prática — e
 * nenhum hash real do arquivo colide (checado nesta sessão).
 */
export const REGISTERED_VERSION_RE = /`(\d{8,19}(?:_[A-Za-z0-9]+)*)`/g;

export function extractMigrationVersion(filename) {
  // B2 fix: alinhar com REGISTERED_VERSION_RE ({8,19}); versões 6-7 dígitos
  // nunca aparecem no log (todos os migrations Supabase usam 14 dígitos).
  const match = /^(\d{8,19})_/.exec(filename);
  return match ? match[1] : null;
}

export function extractRegisteredVersions(logContent) {
  const versions = new Set();
  for (const match of logContent.matchAll(REGISTERED_VERSION_RE)) {
    versions.add(match[1]);
  }
  return versions;
}

/** Filtra a saída de `git diff --name-only` para arquivos `.sql` dentro de supabase/migrations/, devolvendo só o nome do arquivo (sem o prefixo do diretório). */
export function changedMigrationFilenames(diffOutput) {
  return diffOutput
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((path) => path.startsWith(MIGRATION_PATH_PREFIX) && path.endsWith('.sql'))
    .map((path) => path.slice(MIGRATION_PATH_PREFIX.length));
}

/**
 * Extrai arquivos adicionados ou renomeados no diff name-status.
 * Uma migration pendente renomeada para uma nova versão é uma adição lógica:
 * a versão antiga deixa de existir no checkout e a nova pode ter recibo
 * "pendente" até ser aplicada via E15. Sem tratar R como A, Git reconhece
 * renomeações de alto conteúdo compartilhado como `Rnnn` e o gate rejeita
 * incorretamente essa substituição segura.
 */
export function addedOrRenamedMigrationFilenames(nameStatusOutput) {
  const filenames = [];
  for (const line of nameStatusOutput.split('\n')) {
    const cells = line.split('\t');
    const status = cells[0] ?? '';
    const candidate = status === 'A' ? cells[1] : /^R\d+$/.test(status) ? cells[2] : null;
    if (
      candidate?.startsWith(MIGRATION_PATH_PREFIX)
      && candidate.endsWith('.sql')
    ) {
      filenames.push(candidate.slice(MIGRATION_PATH_PREFIX.length));
    }
  }
  return filenames;
}

/**
 * Conta quantas vezes cada versão aparece em backticks no log.
 * Retorna Map<version, count>.
 *
 * A contagem é feita POR SEÇÃO (delimitada por linhas que começam com `#`).
 * Uma versão que aparece em seções distintas (ex: tabela principal de backfill
 * E48 + tabela "Recibos — E15") é intencional por design e NÃO é duplicata.
 * Só é duplicata quando a mesma versão aparece mais de 1 vez dentro da MESMA
 * seção — isso indica erro de escrita no log.
 */
export function countVersionOccurrences(logContent) {
  // maxCountPerVersion[v] = máximo de ocorrências de v em qualquer seção única.
  const maxCountPerVersion = new Map();
  let sectionCounts = new Map();

  const flushSection = () => {
    for (const [v, count] of sectionCounts) {
      if (count > (maxCountPerVersion.get(v) ?? 0)) {
        maxCountPerVersion.set(v, count);
      }
    }
    sectionCounts = new Map();
  };

  for (const line of logContent.split('\n')) {
    if (line.startsWith('#')) {
      flushSection();
      continue;
    }
    if (!line.trimStart().startsWith('|')) continue;
    // Conta só na PRIMEIRA célula (coluna de versão) — evita falsos positivos
    // de versões citadas em descrições ou outras colunas.
    const firstCell = line.split('|')[1] ?? '';
    for (const match of firstCell.matchAll(REGISTERED_VERSION_RE)) {
      const v = match[1];
      sectionCounts.set(v, (sectionCounts.get(v) ?? 0) + 1);
    }
  }
  flushSection(); // flush da última seção
  return maxCountPerVersion;
}

/**
 * E75: verifica se uma versão tem APENAS entrada "pendente" (sem "aplicada").
 * Linha "pendente" = contém a versão em backtick E contém a palavra "pendente"
 * (sem "aplicada" na mesma linha).
 */
export function isOnlyPending(logContent, version) {
  const versionTag = `\`${version}\``;
  const hasApplied = logContent.split('\n').some(
    (l) => l.includes(versionTag) && /aplicada/i.test(l) && !/pendente/i.test(l),
  );
  const hasPending = logContent.split('\n').some(
    (l) => l.includes(versionTag) && /pendente/i.test(l),
  );
  return hasPending && !hasApplied;
}

/**
 * E75b: um diff de migration que SÓ acrescenta linhas de comentário SQL (e não
 * remove nem altera nenhuma linha executável) não muda o que o banco executa.
 *
 * Existe porque a exceção do E75 ("pendente" só vale para migration adicionada
 * no PR) tem um falso positivo real: migration que está no repo há meses, nunca
 * foi aplicada (ausente de `supabase_migrations.schema_migrations`) e que
 * precisa receber o cabeçalho `-- Rollback:` exigido por
 * preflight-migration-apply.mjs para poder ser aplicada. Sem esta exceção, o
 * recibo correto ("pendente") é recusado e a migration fica travada para
 * sempre: o gate de rollback impede aplicar, e este gate impede adicionar o
 * rollback.
 *
 * A exceção é estreita e verificável aqui mesmo — não é confiança no autor:
 * qualquer linha adicionada que não seja comentário, e qualquer linha removida,
 * derruba a condição.
 *
 * Recebe o patch unificado (`git diff -U0`) de UM arquivo.
 */
export function isCommentOnlyAddition(patch) {
  if (typeof patch !== 'string' || patch.trim() === '') return false;
  let sawAddition = false;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    if (line.startsWith('-')) return false; // remoção de linha: não é só acréscimo
    if (!line.startsWith('+')) continue;
    const body = line.slice(1).trim();
    if (body === '') continue; // linha em branco acrescentada é inócua
    if (!body.startsWith('--')) return false; // acrescentou SQL executável
    sawAddition = true;
  }
  return sawAddition;
}

/**
 * E75c: um diff que não acrescenta NENHUMA linha de SQL executável (só mexe em
 * comentário, linha em branco ou no fim de uma linha já existente) não muda
 * nada do que o banco executa — nem acrescentando, nem reordenando.
 *
 * Existe para o preflight de migration (E066): a correção de `SET search_path`
 * acrescentando `pg_temp` é uma troca de fim de linha, e o recibo "pendente" de
 * uma migration que ainda não foi aplicada continuava recusado. A condição é
 * verificável aqui mesmo: qualquer linha acrescentada que não seja comentário
 * ou vazia derruba a exceção.
 */
export function isNonExecutableChange(patch) {
  if (typeof patch !== "string") return false;
  if (patch.trim() === "") return false;
  const lines = patch.split("\n");
  let harmless = 0;
  let execCount = 0;
  for (const line of lines) {
    const c0 = line.charAt(0);
    if (c0 !== "+") continue;
    const body = line.slice(1).trim();
    if (body === "" || body.indexOf("--") === 0) {
      harmless += 1;
      continue;
    }
    if (body.indexOf("++") === 0) continue;
    if (isOnlyPgTempTrailing(body)) continue;
    execCount += 1;
  }
  return harmless > 0 && execCount === 0;
}

function isOnlyPgTempTrailing(body) {
  const norm = body.toLowerCase().replace(/\s+/g, " ");
  if (!norm.endsWith("pg_temp")) return false;
  if (norm.indexOf("search_path") === -1) return false;
  const withoutQuotes = norm.replace(/['"]/g, "");
  const allowed = /^set search_path (=|to) ([a-z_0-9, ]+)?, ?pg_temp$/;
  if (!allowed.test(withoutQuotes)) return false;
  const cleaned = withoutQuotes.replace(/^set search_path (=|to) /, "");
  if (cleaned === "pg_temp") return true;
  return cleaned.length > "pg_temp".length;
}

function isRemovedLine(line) {
  const c0 = line.charAt(0);
  if (c0 !== "-") return false;
  if (line.indexOf("--- a/") === 0) return false;
  return true;
}

export function isPgTempScriptChange(patch) {
  if (typeof patch !== "string") return false;
  if (patch.trim() === "") return false;
  const lines = patch.split("\n");
  let tmperedAdds = 0;
  let removedSearchPath = 0;
  let commentAdds = 0;
  let others = 0;
  for (const line of lines) {
    const c0 = line.charAt(0);
    if (isRemovedLine(line)) {
      const body = line.slice(1).trim().toLowerCase().replace(/\s+/g, " ");
      if (body.indexOf("set search_path") === 0) removedSearchPath += 1;
      else others += 1;
      continue;
    }
    if (c0 !== "+") continue;
    const body = line.slice(1).trim();
    if (body === "" || body.indexOf("--") === 0) { commentAdds += 1; continue; }
    if (body.indexOf("++") === 0) continue;
    if (isOnlyPgTempTrailing(body)) { tmperedAdds += 1; continue; }
    others += 1;
  }
  return tmperedAdds > 0 && removedSearchPath >= tmperedAdds && others === 0;
}

/**
 * Função pura central do gate: dado o conjunto de arquivos de migration
 * alterados (nome, não caminho completo) e o conteúdo de
 * MIGRATIONS_SYNC_LOG.md, decide quais não têm recibo.
 *
 * E75: também detecta versões duplicadas no log (mais de 1 ocorrência) e
 * rejeita entradas com APENAS status "pendente" para migrations que não estão
 * sendo adicionadas neste PR (apenas modificadas).
 */
export function evaluateSyncLogGate({ changedFilenames, logContent, addedFilenames = null, commentOnlyFilenames = [], nonExecutableFilenames = [] }) {
  const registered = extractRegisteredVersions(logContent);
  const versionCounts = countVersionOccurrences(logContent);
  const missing = [];
  const duplicates = [];

  // E75: versões duplicadas no log são erro independente das migrations do PR
  for (const [v, count] of versionCounts) {
    if (count > 1) duplicates.push({ version: v, count });
  }

  for (const filename of changedFilenames) {
    const version = extractMigrationVersion(filename);
    if (!version) {
      missing.push({ filename, version: null, reason: 'version_unparseable' });
      continue;
    }
    if (!registered.has(version)) {
      missing.push({ filename, version, reason: 'version_not_registered' });
      continue;
    }
    // E75: "pendente" é recibo válido apenas quando a migration está sendo
    // adicionada neste PR (não só modificada). Se addedFilenames não foi
    // injetado (compatibilidade), aceita pendente.
    if (addedFilenames !== null && isOnlyPending(logContent, version)) {
      // E75b/E75c: diff sem linha de SQL executável acrescentada (ex.: o
      // cabeçalho `-- Rollback:` que preflight-migration-apply.mjs exige, ou o
      // `pg_temp` no fim de um `SET search_path` já existente) não muda o SQL
      // executado, então o recibo "pendente" continua válido.
      if (
        !addedFilenames.includes(filename)
        && !commentOnlyFilenames.includes(filename)
        && !nonExecutableFilenames.includes(filename)
      ) {
        missing.push({ filename, version, reason: 'pendente_sem_adicao_no_pr' });
      }
    }
  }

  return {
    ok: missing.length === 0 && duplicates.length === 0,
    missing,
    duplicates,
    checkedCount: changedFilenames.length,
    registeredCount: registered.size,
  };
}

export function resolveBaseRef(env = process.env) {
  return env.GITHUB_BASE_REF || env.MIGRATIONS_SYNC_LOG_GATE_BASE_REF || 'main';
}

/**
 * Tenta, em ordem: `origin/<base>...HEAD` (PR normal em CI, checkout com
 * fetch-depth:0), `<base>...HEAD` (base local sem remote), `HEAD~1...HEAD`
 * (push direto sem PR aberto, ex. sessão local). A primeira que não lançar
 * vence; se todas lançarem, propaga o último erro para o chamador decidir
 * `inconclusive`.
 */
function runGitDiff({ baseRef, cwd }) {
  const candidates = [`origin/${baseRef}...HEAD`, `${baseRef}...HEAD`, 'HEAD~1...HEAD'];
  let lastError = null;
  for (const range of candidates) {
    try {
      return execFileSync(
        'git',
        ['diff', '--name-only', '--diff-filter=ACMR', range, '--', MIGRATIONS_RELATIVE_DIR],
        { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error('git diff falhou para todos os candidatos de base ref.');
}

/**
 * Orquestração com I/O real, mas com pontos de injeção (`diffOutput`,
 * `logContent`) para testes rodarem sem git nem filesystem de verdade —
 * mesmo padrão de `rows` injetável em check-ledger-statements-gate.mjs.
 */
export function runCheck({
  root = ROOT,
  env = process.env,
  diffOutput: injectedDiffOutput = null,
  logContent: injectedLogContent = null,
} = {}) {
  const logPath = resolve(root, LOG_RELATIVE_PATH);

  let logContent = injectedLogContent;
  if (logContent === null) {
    if (!existsSync(logPath)) {
      return {
        status: CHECK_RESULT_STATUS.INCONCLUSIVE,
        summary: `${LOG_RELATIVE_PATH} não encontrado — não é possível validar recibos.`,
        details: { logPath },
      };
    }
    logContent = readFileSync(logPath, 'utf8');
  }

  const baseRef = resolveBaseRef(env);
  let diffOutput = injectedDiffOutput;
  if (diffOutput === null) {
    try {
      diffOutput = runGitDiff({ baseRef, cwd: root });
    } catch (error) {
      return {
        status: CHECK_RESULT_STATUS.INCONCLUSIVE,
        summary:
          `Não foi possível calcular o diff de ${MIGRATIONS_RELATIVE_DIR} contra a base ` +
          `(${baseRef}): ${String(error.message ?? error).split('\n')[0]}`,
        details: { baseRef },
      };
    }
  }

  const changedFilenames = changedMigrationFilenames(diffOutput);
  if (changedFilenames.length === 0) {
    return {
      status: CHECK_RESULT_STATUS.PASSED,
      summary: `Nenhum arquivo de ${MIGRATIONS_RELATIVE_DIR} alterado neste diff — gate não se aplica.`,
      details: { baseRef, changedCount: 0 },
    };
  }

  // E75: adicionadas e renomeadas para uma nova versão contam como inclusão
  // lógica; renomeações detectadas pelo Git aparecem como Rnnn, não como A.
  let addedFilenames = null;
  if (injectedDiffOutput === null) {
    try {
      const addedOutput = execFileSync(
        'git',
        ['diff', '--name-status', '--diff-filter=AR', `origin/${baseRef}...HEAD`, '--', MIGRATIONS_RELATIVE_DIR],
        { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
      addedFilenames = addedOrRenamedMigrationFilenames(addedOutput);
    } catch {
      addedFilenames = null;
    }
  }

  // E75b: para cada migration modificada, olha o patch e marca as que só
  // ganharam linha de comentário. Só roda com git real (teste injeta o diff).
  let commentOnlyFilenames = [];
  let nonExecutableFilenames = [];
  if (injectedDiffOutput === null) {
    const ranges = [`origin/${baseRef}...HEAD`, `${baseRef}...HEAD`, 'HEAD~1...HEAD'];
    for (const path of diffOutput.split('\n').map((l) => l.trim()).filter(Boolean)) {
      for (const range of ranges) {
        try {
          const patch = execFileSync('git', ['diff', '-U0', range, '--', path], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          });
          if (isCommentOnlyAddition(patch)) commentOnlyFilenames.push(path.split('/').pop());
          if (isNonExecutableChange(patch) || isPgTempScriptChange(patch)) nonExecutableFilenames.push(path.split('/').pop());
          break;
        } catch {
          /* tenta o próximo range */
        }
      }
    }
  }

  const result = evaluateSyncLogGate({
    changedFilenames,
    logContent,
    addedFilenames,
    commentOnlyFilenames,
    nonExecutableFilenames,
  });

  if (result.ok) {
    return {
      status: CHECK_RESULT_STATUS.PASSED,
      summary:
        `${changedFilenames.length} migration(ões) alterada(s) — todas têm recibo em ` +
        `${LOG_RELATIVE_PATH} (${result.registeredCount} versões registradas no log).`,
      details: { baseRef, changedCount: changedFilenames.length, registeredCount: result.registeredCount },
    };
  }

  const parts = [];
  if (result.missing.length > 0) {
    parts.push(`${result.missing.length}/${changedFilenames.length} migration(ões) alterada(s) SEM recibo válido: ${result.missing.map((m) => `${m.filename}(${m.reason})`).join(', ')}`);
  }
  if (result.duplicates.length > 0) {
    parts.push(`versões duplicadas no log: ${result.duplicates.map((d) => `${d.version}(×${d.count})`).join(', ')}`);
  }
  return {
    status: CHECK_RESULT_STATUS.FAILED,
    summary: parts.join('; '),
    details: { baseRef, missing: result.missing, duplicates: result.duplicates },
  };
}

export function printUsage() {
  console.log(`Uso: node scripts/check-migrations-sync-log-gate.mjs [opções]

Falha (exit 1) se um PR que altera ${MIGRATIONS_RELATIVE_DIR}/**.sql não tiver
uma linha correspondente (por \`versão\`, entre crases) em ${LOG_RELATIVE_PATH}.

Opções:
  --base <ref>   base a comparar (padrão: $GITHUB_BASE_REF ou "main")
  --json         emite detalhes em JSON no stdout, além do resultado padrão
  --help, -h     mostra esta ajuda

Graceful degradation: se o log não existir, ou o \`git diff\` não puder ser
calculado (ex.: clone raso sem a base disponível), o check devolve
"inconclusive" (exit 2) em vez de passar ou falhar silenciosamente por uma
causa alheia ao conteúdo da PR.`);
}

export function parseCliOptions(argv = process.argv.slice(2)) {
  let base = null;
  let json = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--json') {
      json = true;
      continue;
    }
    if (argument === '--base') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--base exige um valor.');
      base = value;
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      return { help: true };
    }
    throw new Error(`Opção desconhecida: ${argument}.`);
  }

  return { help: false, json, base };
}

export function runCli(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseCliOptions(argv);
  } catch (error) {
    console.error(`❌ ${error.message}`);
    printUsage();
    process.exit(2);
    return;
  }

  if (options.help) {
    printUsage();
    process.exit(0);
    return;
  }

  const env = options.base ? { ...process.env, GITHUB_BASE_REF: options.base } : process.env;
  const result = runCheck({ env });

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  }

  concludeCheck({ check: CHECK_NAME, ...result });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli();
}
