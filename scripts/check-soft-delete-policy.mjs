#!/usr/bin/env node
/**
 * Gate: política soft-delete (auditoria 20-dim 2026-10-02, item processo).
 *
 * Toda tabela de NEGÓCIO criada em migration nova deve ter coluna
 * `deleted_at`/`archived_at` (soft-delete) OU justificativa explícita.
 * Baseline ratchet: só falha se a contagem de tabelas-sem-soft-delete
 * AUMENTAR — o estoque atual (tabelas pré-política) está congelado na
 * baseline `.soft-delete-baseline.json`.
 *
 * Exempt:
 *   • comentário `-- soft-delete-exempt: <motivo>` dentro do statement
 *   • tabelas explicitamente utilitárias listadas em SYSTEM_TABLES abaixo
 *     (logs, stages Bronze, junctions de cache — append-only por contrato)
 *
 * Uso:
 *   node scripts/check-soft-delete-policy.mjs           # gate
 *   node scripts/check-soft-delete-policy.mjs --update  # regravar baseline
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runBaselineGate } from './lib/baseline-gate.mjs';

const ROOT = process.cwd();
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');

// Tabelas utilitárias onde DELETE físico / append-only é o contrato correto.
const SYSTEM_TABLES = new Set([
  'schema_migrations',
  'seed_types',
  'spatial_ref_sys',
]);

// Snapshots de backup (`CREATE TABLE ... AS SELECT`) são imutáveis por definição —
// soft-delete não se aplica a cópia de segurança.
const BACKUP_TABLE_RE = /^_(bkp|bak|backup)_/;

/**
 * Devolve o SQL com comentários, strings e blocos dollar-quoted trocados por
 * espaços de mesmo tamanho (preserva offsets). Sem isso, um `create table`
 * citado dentro de um COMMENT (ou de um corpo de função em `$c$...$c$`)
 * contava como tabela nova e derrubava o gate.
 */
function stripNonCode(sql) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === '-' && next === '-') {
      let end = sql.indexOf('\n', i);
      if (end === -1) end = sql.length;
      out += blank(sql.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '/' && next === '*') {
      const close = sql.indexOf('*/', i + 2);
      const end = close === -1 ? sql.length : close + 2;
      out += blank(sql.slice(i, end));
      i = end;
      continue;
    }
    if (ch === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") {
          j += 2;
          continue;
        }
        if (sql[j] === "'") {
          j += 1;
          break;
        }
        j += 1;
      }
      out += blank(sql.slice(i, j));
      i = j;
      continue;
    }
    if (ch === '$') {
      const tagMatch = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
      if (tagMatch) {
        const tag = tagMatch[0];
        const close = sql.indexOf(tag, i + tag.length);
        const end = close === -1 ? sql.length : close + tag.length;
        out += blank(sql.slice(i, end));
        i = end;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

function scan() {
  const counts = new Map();
  // GUARD: diretório renomeado/ausente dava "atual: 0" e o gate comemorava.
  if (!existsSync(MIGRATIONS_DIR)) {
    console.error(`❌ ${MIGRATIONS_DIR} não encontrado — não há o que varrer.`);
    process.exit(2);
  }

  const CREATE_TABLE_RE = /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."']+)/gi;

  for (const file of readdirSync(MIGRATIONS_DIR)) {
    if (!file.endsWith('.sql')) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    // Comentários, strings e corpos dollar-quoted viram espaços de mesmo tamanho:
    // preserva offsets e evita casar `create table` citado em COMMENT/função.
    const code = stripNonCode(sql);
    let violations = 0;

    // Extrai TODO statement CREATE TABLE (até o próximo ';'), independente de
    // dois statements dividirem a mesma linha.
    for (const m of code.matchAll(CREATE_TABLE_RE)) {
      const table = m[1].replace(/["']/g, '').split('.').pop().toLowerCase();
      if (SYSTEM_TABLES.has(table)) continue;
      // Snapshot de backup (`_bkp_*`): cópia imutável, soft-delete não se aplica.
      if (BACKUP_TABLE_RE.test(table)) continue;
      const stmtEnd = code.indexOf(';', m.index) + 1 || code.length;
      const stmt = code.slice(m.index, stmtEnd);
      // Marcação `soft-delete-exempt` é um comentário — buscar na região do
      // statement INCLUINDO comentários desde o ';' do statement anterior.
      const region = sql.slice(sql.lastIndexOf(';', m.index) + 1, stmtEnd);
      if (/soft-delete-exempt/i.test(region)) continue;
      // Tabela não-BRONZE precisa de deleted_at OU archived_at. Stages raw/*
      // (append-only por design Medallion) ficam fora — marcadas com exempt.
      if (!/\b(deleted_at|archived_at)\b/i.test(stmt)) violations += 1;
    }
    if (violations > 0) counts.set(relative(ROOT, join(MIGRATIONS_DIR, file)), violations);
  }
  return counts;
}

runBaselineGate({
  baselineFile: '.soft-delete-baseline.json',
  label: 'Soft-delete policy gate',
  description:
    'Tabelas criadas em migration sem coluna deleted_at/archived_at e sem marcação soft-delete-exempt (política em docs/db/POLITICA_SOFT_DELETE.md).',
  totalKey: 'tablesWithoutSoftDelete',
  fixHint:
    'Adicione `deleted_at timestamptz` (recomendado) ou `archived_at` na tabela nova, ' +
    'OU marque o statement com `-- soft-delete-exempt: <motivo>` quando a tabela for ' +
    'append-only/log/stage (ver docs/db/POLITICA_SOFT_DELETE.md). ' +
    'Para regravar a baseline após decisão consciente: npm run check:soft-delete-policy:update',
  scan,
});
