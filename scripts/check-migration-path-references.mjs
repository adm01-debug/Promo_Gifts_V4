#!/usr/bin/env node
/**
 * check-migration-path-references.mjs
 *
 * Falha CI quando algum arquivo do repo referencia um caminho inexistente sob:
 *   - supabase/migrations/
 *   - supabase/migrations-snapshot/
 *   - qa/migrations-draft/
 *
 * Motivação: já aconteceu de mensagens/PRs/docs citarem
 * `supabase/migrations-snapshot/ALL_IN_ONE.sql` quando o arquivo ainda não
 * existia. Este gate evita que uma referência quebrada entre no `main`.
 *
 * Uso:
 *   node scripts/check-migration-path-references.mjs
 *
 * Regras:
 *   • Varre .md, .mdx, .txt, .yml, .yaml, .json, .ts, .tsx, .js, .mjs, .cjs, .sh
 *   • Ignora node_modules, dist, build, .git, coverage, playwright-report,
 *     test-results, .lovable, medallion (docs de arquitetura, links soltos)
 *     e graphify-out/cache (índice derivado que preserva paths históricos).
 *   • Extrai path via regex; considera OK se o arquivo/dir existe no repo,
 *     ou se a referência é um glob (contém `*`), ou é o próprio path base
 *     (`supabase/migrations/`).
 *   • Ignora blocos de código diff/log de commit (linhas começando com `+++`/`---`).
 */

import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, relative, extname, sep } from 'node:path';

const ROOT = process.cwd();
const BASELINE_PATH = join(ROOT, '.migration-refs-baseline.json');
const UPDATE_BASELINE = process.argv.includes('--update-baseline');
const EXT_ALLOW = new Set([
  '.md', '.mdx', '.txt', '.yml', '.yaml', '.json',
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.sh',
]);
const IGNORE_DIRS = new Set([
  'node_modules', 'dist', 'build', '.git', 'coverage',
  'playwright-report', 'test-results', '.lovable', '.next',
  'medallion', // docs internos de arquitetura, links soltos aceitos
  '.workspace', '.agents', '.claude',
]);
// Todo o graphify-out/ é conteúdo derivado (grafo, wiki, manifesto, cache).
// Ele pode reter paths históricos de migrations já reconciliadas e não deve
// fazer o gate falhar por texto derivado (E13.3).
// analise-branches/ é o mesmo caso (E13.3): são dossiês e relatórios SOBRE branches
// que nunca entraram na main. Eles citam, de propósito, o nome do arquivo de migration
// que cada branch criou — arquivo que por definição não existe na main. Varrer essa
// pasta fazia o gate reprovar 43 referências corretas e travava todo PR não-docs-only
// (Gate 1 passo 9 → Gate Final), inclusive na própria main.
const IGNORE_RELATIVE_DIRS = new Set([
  'graphify-out/cache',
  'graphify-out',
  'analise-branches',
  // analise-prs/ é o mesmo caso de analise-branches/: dossiês SOBRE PRs, muitas delas
  // nunca mergeadas, que citam de propósito o nome do arquivo de migration que cada PR
  // criou — arquivo que por definição não existe na main. Sem isto, resgatar os dossiês
  // faz o gate reprovar 23 referências corretas.
  'analise-prs',
  // docs/auditoria-planejado-nao-implementado-*/ é o mesmo caso (E13.3): auditoria
  // recuperada dos agentes que lista, de propósito, cada migration citada em
  // branch/PR nunca mergeada — caminho que por definição não existe na main.
  // Escopo exato da pasta: docs/ de auditoria continuam sendo documentos históricos,
  // e o restante de docs/ segue varrido normalmente.
  'docs/auditoria-planejado-nao-implementado-2026-11-28',
  'docs/auditoria-planejado-nao-executado-2026-10-11',
  // docs/coordenacao/ é o mesmo caso (E13.3): é o ledger de trabalho entre agentes —
  // conflitos-semanticos.md registra, de propósito, a migration que cada PR criou (inclusive
  // PRs fechadas sem merge) e reservas-ativas.md/auditoria-prs-fechadas.md listam os arquivos
  // de PRs em aberto. Citar o path de migration de PR não mergeada é o objetivo desses
  // documentos, então a varredura reprovava referências corretas e travava o Gate 1.3 de
  // toda PR não-docs-only, inclusive partindo da main limpa.
  'docs/coordenacao',
]);
// Arquivos que só falam de paths (README/snapshot meta), varremos normal —
// mas ignoramos o próprio SELF para não recursivar em exemplos.
const SELF = 'scripts/check-migration-path-references.mjs';

// Regex captura ocorrências como:
//   supabase/migrations/20260101_x.sql
//   `supabase/migrations-snapshot/ALL_IN_ONE.sql`
//   qa/migrations-draft/2026-06-27_quotes_status_allow_cancelled.sql
// O prefixo aceita qualquer não-word-char: `[^\w]` cobre `./supabase/...`,
// `](/supabase/...)`, `path:`, `ver=` e `→` — delimitadores que a classe
// anterior `[\s`("'\[<]` deixava escapar (evasão real, provada em auditoria).
// Só não casa quando o char anterior é [A-Za-z0-9_] (ex.: `xsupabase/...`),
// que é o caso que o delimitador existe para proteger.
const PATH_RE =
  /(?:^|[^\w])((?:supabase\/migrations(?:-snapshot)?|qa\/migrations-draft)\/[A-Za-z0-9_./*-]+)/g;

// Referências "base" que sempre existem se o dir existir — não são citação de arquivo.
const BASE_PATHS = new Set([
  'supabase/migrations',
  'supabase/migrations/',
  'supabase/migrations-snapshot',
  'supabase/migrations-snapshot/',
  'qa/migrations-draft',
  'qa/migrations-draft/',
]);

// Só arquivos versionados entram no gate: artefatos locais não rastreados
// (ex.: cache do graphify) existem no dev box mas não no checkout do CI —
// varrer o filesystem faria o resultado divergir entre os dois ambientes.
const TRACKED = new Set(
  execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean),
);

const problems = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (IGNORE_DIRS.has(entry) || entry.startsWith('.')) {
      if (entry === '.github') { /* varrer workflows */ } else continue;
    }
    const full = join(dir, entry);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) {
      const rel = relative(ROOT, full).split(sep).join('/');
      if (IGNORE_DIRS.has(entry) || IGNORE_RELATIVE_DIRS.has(rel)) continue;
      walk(full);
    } else if (st.isFile()) {
      const rel = relative(ROOT, full).split(sep).join('/');
      if (rel === SELF) continue;
      if (!TRACKED.has(rel)) continue;
      if (!EXT_ALLOW.has(extname(entry))) continue;
      scanFile(full, rel);
    }
  }
}

function scanFile(full, rel) {
  let text;
  try { text = readFileSync(full, 'utf8'); } catch { return; }
  if (!/(supabase\/migrations|qa\/migrations-draft)/.test(text)) return;

  const lines = text.split('\n');
  lines.forEach((line, i) => {
    // pula linhas de diff (ex.: patches/commits pegos em docs)
    const trimmed = line.trimStart();
    if (trimmed.startsWith('+++') || trimmed.startsWith('---')) return;
    // pula linhas comentadas como "não encontrei o arquivo ..." em CHANGELOG?
    // (mantemos strict — se a linha ativa cita, precisa existir)

    let m;
    PATH_RE.lastIndex = 0;
    while ((m = PATH_RE.exec(line)) !== null) {
      const raw = m[1].replace(/[.,;:)`"'\]>]+$/, '');
      if (BASE_PATHS.has(raw) || BASE_PATHS.has(raw + '/')) continue;
      if (raw.includes('...') || raw.includes('\u2026')) continue;   // truncado
      if (raw.includes('*') || raw.includes('**')) continue;         // glob
      if (/\{[^}]+\}/.test(raw)) continue;                            // template
      if (/<[^>]+>/.test(raw)) continue;                              // placeholder
      if (/YYYY|MMDD|HHMMSS|slug|timestamp/i.test(raw)) continue;     // exemplo genérico
      const abs = join(ROOT, raw);
      if (existsSync(abs)) continue;

      problems.push({ file: rel, line: i + 1, ref: raw });
    }
  });
}

walk(ROOT);

// ---- Baseline (legado congelado) ----
let baseline = { entries: [] };
try {
  baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') {
    console.error(`\n❌ Baseline ilegível (${relative(ROOT, BASELINE_PATH)}): ${e.message}`);
    console.error('\nProvável merge conflict não resolvido ou edição manual quebrou o JSON.');
    console.error('Corrija o arquivo ou regenere com --update-baseline.\n');
    process.exit(1);
  }
}
const baselineSet = new Set(
  (baseline.entries || []).map((e) => `${e.file}|${e.ref}`),
);
const isBaselined = (p) => baselineSet.has(`${p.file}|${p.ref}`);

if (UPDATE_BASELINE) {
  const uniq = new Map();
  for (const p of problems) uniq.set(`${p.file}|${p.ref}`, { file: p.file, ref: p.ref });
  const next = {
    _comment: baseline._comment || 'Referências legadas congeladas — NOVAS entradas requerem justificativa no PR.',
    entries: [...uniq.values()].sort((a, b) => (a.file + a.ref).localeCompare(b.file + b.ref)),
  };
  writeFileSync(BASELINE_PATH, JSON.stringify(next, null, 2) + '\n');
  console.log(`📝 Baseline atualizada com ${next.entries.length} entrada(s).`);
  process.exit(0);
}

const newProblems = problems.filter((p) => !isBaselined(p));
const stale = [...baselineSet].filter(
  (key) => !problems.some((p) => `${p.file}|${p.ref}` === key),
);

if (newProblems.length) {
  console.error(
    `\n❌ ${newProblems.length} NOVA(S) referência(s) a arquivo(s) inexistente(s) sob supabase/migrations{,-snapshot}/ ou qa/migrations-draft/:\n`,
  );
  for (const p of newProblems) {
    console.error(`  ${p.file}:${p.line} → ${p.ref}`);
  }
  console.error(
    '\nCorreções possíveis:',
    '\n  • Gerar o arquivo faltante (ex.: `npm run schema:snapshot`).',
    '\n  • Corrigir o caminho na referência.',
    '\n  • Remover a menção obsoleta.',
    '\n  • Como último recurso: `node scripts/check-migration-path-references.mjs --update-baseline` e justificar no PR.\n',
  );
  process.exit(1);
}

if (stale.length) {
  console.error(
    `\n⚠️  ${stale.length} entrada(s) da baseline não são mais referências quebradas (limpar):\n`,
  );
  for (const s of stale) console.error(`  ${s.replace(/\|/g, ' → ')}`);
  console.error(
    '\nRode: node scripts/check-migration-path-references.mjs --update-baseline\n',
  );
  process.exit(1);
}

console.log(
  `✅ Nenhuma NOVA referência quebrada. (${baselineSet.size} entrada(s) legadas na baseline.)`,
);
