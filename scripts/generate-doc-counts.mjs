#!/usr/bin/env node
/**
 * Q23 — gera os números de contagem que aparecem em `README.md` e `STATUS.md`.
 *
 * Os docs do projeto carregavam contagens defasadas (332 migrations, 81 edge
 * functions, 1.564 arquivos SQL) porque ninguém as recalculava. Este script
 * deriva os números do próprio repositório e reescreve apenas os trechos
 * marcados entre `<!-- counts:<chave> -->` e `<!-- /counts:<chave> -->`.
 *
 * Uso:
 *   node scripts/generate-doc-counts.mjs            # mostra o diff que faria
 *   node scripts/generate-doc-counts.mjs --write    # reescreve os arquivos
 *   node scripts/generate-doc-counts.mjs --json     # só os números calculados
 *   node scripts/generate-doc-counts.mjs --check    # exit 1 se algum doc estiver defasado
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Conta entradas de diretório que satisfazem `predicate` (não recursivo). */
export function countEntries(dir, predicate) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  return entries.filter(predicate).length;
}

/** Conta arquivos recursivamente cujo caminho satisfaz `predicate`. */
export function countFiles(dir, predicate) {
  let total = 0;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      total += countFiles(full, predicate);
    } else if (predicate(entry.name, full)) {
      total += 1;
    }
  }
  return total;
}

/**
 * Calcula todos os números deriváveis do repositório.
 * Somente contagens de arquivos/diretórios — nada que exija banco de dados.
 */
export function collectCounts(root = ROOT) {
  const migrationsDir = path.join(root, 'supabase', 'migrations');
  const functionsDir = path.join(root, 'supabase', 'functions');
  return {
    migrations: countEntries(migrationsDir, (e) => e.isFile() && e.name.endsWith('.sql')),
    edge_functions: countEntries(
      functionsDir,
      (e) => e.isDirectory() && !e.name.startsWith('_') && !['node_modules', 'tests'].includes(e.name),
    ),
    workflows: countEntries(
      path.join(root, '.github', 'workflows'),
      (e) => e.isFile() && (e.name.endsWith('.yml') || e.name.endsWith('.yaml')),
    ),
    components: countFiles(
      path.join(root, 'src', 'components'),
      (name) => name.endsWith('.tsx') && !name.includes('.test.') && !name.includes('.spec.'),
    ),
    pages: countFiles(
      path.join(root, 'src', 'pages'),
      (name) => name.endsWith('.tsx') && !name.includes('.test.') && !name.includes('.spec.'),
    ),
    test_files: countFiles(
      path.join(root, 'src'),
      (name) =>
        name.endsWith('.test.ts') ||
        name.endsWith('.test.tsx') ||
        name.endsWith('.spec.ts') ||
        name.endsWith('.spec.tsx'),
    ),
  };
}

/** `1234` -> `1.234` (pt-BR, sem depender de ICU). */
export function formatNumber(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Localiza todos os blocos marcados num texto.
 * @returns {{key: string, start: number, end: number, inner: string}[]}
 */
export function findBlocks(text) {
  const re = /<!-- counts:([a-z_]+) -->([\s\S]*?)<!-- \/counts:\1 -->/g;
  const blocks = [];
  let match;
  while ((match = re.exec(text)) !== null) {
    blocks.push({
      key: match[1],
      start: match.index,
      end: match.index + match[0].length,
      inner: match[2],
    });
  }
  return blocks;
}

/**
 * Reescreve os blocos marcados com os números calculados.
 * Chaves desconhecidas são preservadas (não falham o build).
 */
export function renderDoc(text, counts) {
  return text.replace(/<!-- counts:([a-z_]+) -->([\s\S]*?)<!-- \/counts:\1 -->/g, (whole, key) => {
    if (!(key in counts)) return whole;
    return `<!-- counts:${key} -->${formatNumber(counts[key])}<!-- /counts:${key} -->`;
  });
}

const DOCS = ['README.md', 'STATUS.md'];

function main() {
  const argv = process.argv.slice(2);
  const asJson = argv.includes('--json');
  const write = argv.includes('--write');
  const check = argv.includes('--check');
  const counts = collectCounts();

  if (asJson) {
    console.log(JSON.stringify(counts, null, 2));
    return 0;
  }

  const stale = [];
  for (const doc of DOCS) {
    const file = path.join(ROOT, doc);
    if (!fs.existsSync(file)) continue;
    const original = fs.readFileSync(file, 'utf8');
    const rendered = renderDoc(original, counts);
    if (rendered === original) continue;
    stale.push(doc);
    if (write) fs.writeFileSync(file, rendered);
    else {
      for (const block of findBlocks(original)) {
        if (!(block.key in counts)) continue;
        const want = formatNumber(counts[block.key]);
        if (block.inner !== want) {
          console.log(`[DIFF] ${doc} :: ${block.key} ${block.inner} -> ${want}`);
        }
      }
    }
  }

  if (check) {
    if (stale.length) {
      console.error(
        `[FAIL] Números de doc defasados: ${stale.join(', ')}. Rode: node scripts/generate-doc-counts.mjs --write`,
      );
      return 1;
    }
    console.log('[OK] Números de doc em sincronia com o repositório.');
    return 0;
  }

  if (write) {
    console.log(stale.length ? `[OK] Atualizados: ${stale.join(', ')}` : '[OK] Nada a atualizar.');
    return 0;
  }

  console.log(
    stale.length
      ? `[PENDENTE] ${stale.length} doc(s) defasado(s). Use --write para aplicar.`
      : '[OK] Nada a atualizar.',
  );
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
