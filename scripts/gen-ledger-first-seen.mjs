#!/usr/bin/env node
/**
 * gen-ledger-first-seen.mjs
 *
 * Gera supabase/baseline/ledger-first-seen.json: para cada `version` do ledger
 * (`supabase_migrations.schema_migrations`), a data REAL em que ela apareceu
 * pela primeira vez.
 *
 * POR QUE: a tabela do ledger não tem coluna de data (colunas reais: version,
 * statements, name, created_by, idempotency_key, rollback). Sem data real, o
 * gate `check-migration-receipts.mjs` usava os 14 dígitos do NOME da version
 * como se fossem a data de aplicação — e o nome é escolhido por quem cria o
 * arquivo, então um nome no futuro escondia a migration do gate por dias.
 *
 * FONTE: a branch `contexto` fotografa o ledger de hora em hora em
 * `docs/contexto/supabase/migrations.md`. A data do PRIMEIRO commit cujo
 * snapshot já contém a version é o limite superior de quando ela foi aplicada.
 * Precisão medida contra runs reais do db-apply-migration.yml: 22 a 64 min de
 * ATRASO. A fonte nunca antecipa, só atrasa — e atrasar é o lado seguro aqui
 * (a version fica mais tempo no escopo do gate, nunca menos).
 *
 * Uso:
 *   node scripts/gen-ledger-first-seen.mjs [--ref=origin/contexto]
 *                                          [--out=<path>] [--limit=<n>] [--dry-run]
 *
 * `--limit=<n>` mantém só as N versions mais altas por ordem de nome — o mesmo
 * recorte do gate (`ORDER BY version DESC LIMIT 200`). 0 = todas.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LEDGER_SNAPSHOT = 'docs/contexto/supabase/migrations.md';
const DEFAULT_OUT = path.join(ROOT, 'supabase/baseline/ledger-first-seen.json');
const SCHEMA_VERSION = 1;

function arg(argv, name, fallback) {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

function git(args) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Commits que tocaram o snapshot do ledger, do mais ANTIGO para o mais novo. */
export function listSnapshotCommits(ref) {
  const out = git(['log', ref, '--format=%H %cI', '--reverse', '--', LEDGER_SNAPSHOT]);
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [sha, date] = l.split(' ');
      return { sha, date };
    });
}

/**
 * Versions de um snapshot do ledger. As linhas são `| <version> | <nome> | <n> |`;
 * cabeçalho (`| versão |`) e separador (`|---|`) ficam de fora.
 */
export function parseVersionsFromSnapshot(markdown) {
  const versions = [];
  for (const line of String(markdown).split('\n')) {
    if (!line.trimStart().startsWith('|')) continue;
    const firstCell = (line.split('|')[1] ?? '').trim().replace(/`/g, '');
    if (!/^[A-Za-z0-9_.-]+$/.test(firstCell)) continue;
    versions.push(firstCell);
  }
  return versions;
}

/** { version: ISO do primeiro snapshot que já continha a version }. */
export function buildFirstSeen(commits, readSnapshot) {
  const firstSeen = new Map();
  for (const { sha, date } of commits) {
    let markdown;
    try {
      markdown = readSnapshot(sha);
    } catch {
      // Snapshot ilegível nesse commit (arquivo removido/renomeado): pular é seguro —
      // a version aparece no próximo commit que a contiver, com data mais TARDE.
      continue;
    }
    for (const version of parseVersionsFromSnapshot(markdown)) {
      if (!firstSeen.has(version)) firstSeen.set(version, date);
    }
  }
  return firstSeen;
}

function main() {
  const argv = process.argv.slice(2);
  const ref = arg(argv, 'ref', 'origin/contexto');
  const out = path.resolve(ROOT, arg(argv, 'out', DEFAULT_OUT));
  const limit = Number(arg(argv, 'limit', '0')) || 0;
  const dryRun = argv.includes('--dry-run');

  const commits = listSnapshotCommits(ref);
  if (commits.length === 0) {
    process.stderr.write(
      `[gen-ledger-first-seen] nenhum commit de ${LEDGER_SNAPSHOT} em ${ref}; nada a gerar\n`,
    );
    process.exit(1);
  }

  const firstSeen = buildFirstSeen(commits, (sha) => git(['show', `${sha}:${LEDGER_SNAPSHOT}`]));

  // Ordem decrescente por nome = a mesma do gate (ORDER BY version DESC), então as
  // versions que ele checa ficam no topo do arquivo e o diff é estável.
  let entries = [...firstSeen.entries()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
  if (limit > 0) entries = entries.slice(0, limit);

  const payload = {
    schema_version: SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    source: {
      ref,
      file: LEDGER_SNAPSHOT,
      commits: commits.length,
      oldest_snapshot: commits[0].date,
      newest_snapshot: commits[commits.length - 1].date,
    },
    scope:
      limit > 0
        ? `top-${limit} versions por ordem de nome decrescente (mesmo recorte do gate)`
        : 'todas as versions vistas no histórico do snapshot',
    first_seen: Object.fromEntries(entries),
  };

  const json = `${JSON.stringify(payload, null, 2)}\n`;
  if (dryRun) {
    process.stderr.write(
      `[gen-ledger-first-seen] dry-run: ${entries.length} version(s), ${json.length} bytes (não escrito)\n`,
    );
    return;
  }
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, json);
  process.stderr.write(
    `[gen-ledger-first-seen] ${entries.length} version(s) de ${commits.length} snapshot(s) → ${path.relative(ROOT, out)}\n`,
  );
}

const isMain =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  try {
    main();
  } catch (err) {
    process.stderr.write(`[gen-ledger-first-seen] erro inesperado: ${err.message}\n`);
    process.exit(2);
  }
}
