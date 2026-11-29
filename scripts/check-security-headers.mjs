#!/usr/bin/env node
/**
 * Guard de divergência entre os dois arquivos que declaram headers de segurança.
 *
 * `vercel.json` é a fonte autoritativa em produção; `public/_headers` é o espelho
 * documental (o Vercel não o processa). Sem este gate os dois divergem em silêncio:
 * em 2026-05-24 o `Permissions-Policy` já tinha ficado diferente entre eles.
 *
 * Falha quando:
 *   1. um header essencial some de qualquer um dos dois arquivos;
 *   2. o valor de um header presente nos dois arquivos difere (normalizado);
 *   3. `public/_headers` declara um header essencial que o `vercel.json` não entrega;
 *   4. um bloco de `public/_headers` não declara nenhum header (linha de continuação).
 *
 * Uso:
 *   node scripts/check-security-headers.mjs [--json]
 */
import fs from 'node:fs';
import path from 'node:path';

export const ESSENTIAL_HEADERS = [
  'strict-transport-security',
  'x-frame-options',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'content-security-policy',
];

/** Normaliza o valor de um header para comparação. */
export function normalizeHeaderValue(value) {
  return String(value)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*([,;])\s*/g, '$1')
    .trim();
}

/**
 * @param {unknown} config - conteúdo já parseado de vercel.json
 * @returns {Map<string, { value: string, source: string }>} cabeçalhos do bloco `source: "/(.*)"`
 */
export function extractVercelHeaders(config) {
  const out = new Map();
  const blocks = Array.isArray(config?.headers) ? config.headers : [];
  for (const block of blocks) {
    const source = typeof block?.source === 'string' ? block.source : '';
    if (!/^\/?\(\?:\/\)\*?$/.test(source) && !['/', '/(.*)'].includes(source)) continue;
    for (const h of Array.isArray(block?.headers) ? block.headers : []) {
      const key = typeof h?.key === 'string' ? h.key.toLowerCase().trim() : '';
      if (!key) continue;
      out.set(key, { value: String(h.value ?? ''), source });
    }
  }
  return out;
}

/**
 * Interpreta o formato do arquivo `public/_headers` (regra → linhas `Nome: valor`).
 * @param {string} text
 * @returns {{ rules: Map<string, Map<string, string>>, orphans: { line: number, text: string }[] }}
 */
export function parseHeadersFile(text) {
  const rules = new Map();
  const orphans = [];
  const lines = String(text).split(/\r?\n/);
  let current = null;
  let lastHeaderLine = -1;

  lines.forEach((raw, index) => {
    const line = raw.replace(/\s+$/, '');
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    if (!/^\s/.test(line)) {
      current = trimmed;
      if (!rules.has(current)) rules.set(current, new Map());
      lastHeaderLine = -1;
      return;
    }
    if (current === null) {
      orphans.push({ line: index + 1, text: trimmed });
      return;
    }
    const sep = trimmed.indexOf(':');
    if (sep <= 0) {
      orphans.push({ line: index + 1, text: trimmed });
      return;
    }
    const name = trimmed.slice(0, sep).toLowerCase().trim();
    const value = trimmed.slice(sep + 1).trim();
    rules.get(current).set(name, value);
    lastHeaderLine = index + 1;
  });

  return { rules, orphans, lastHeaderLine };
}

/**
 * @param {Map<string, { value: string }>} vercelHeaders
 * @param {Map<string, Map<string, string>>} headersRules
 * @param {string[]} essential
 */
export function compareHeaders(vercelHeaders, headersRules, essential = ESSENTIAL_HEADERS) {
  const problems = [];
  const mirror = headersRules.get('/*') ?? new Map();

  for (const key of essential) {
    const v = vercelHeaders.get(key);
    if (!v) {
      problems.push({ kind: 'missing-in-vercel', header: key });
      continue;
    }
    const m = mirror.get(key);
    if (m === undefined) {
      problems.push({ kind: 'missing-in-headers', header: key });
      continue;
    }
    if (normalizeHeaderValue(m) !== normalizeHeaderValue(v.value)) {
      problems.push({
        kind: 'value-mismatch',
        header: key,
        vercel: v.value.slice(0, 160),
        headersFile: m.slice(0, 160),
      });
    }
  }

  return problems;
}

function main() {
  const jsonOut = process.argv.slice(2).includes('--json');
  const vercelPath = 'vercel.json';
  const headersPath = path.join('public', '_headers');
  const problems = [];
  const readErrors = [];

  let config = null;
  try {
    config = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  } catch (err) {
    readErrors.push(`${vercelPath}: ${err.message}`);
  }

  let headersText = null;
  try {
    headersText = fs.readFileSync(headersPath, 'utf8');
  } catch (err) {
    readErrors.push(`${headersPath}: ${err.message}`);
  }

  if (config) {
    const vercelHeaders = extractVercelHeaders(config);
    if (headersText !== null) {
      const { rules, orphans } = parseHeadersFile(headersText);
      problems.push(...compareHeaders(vercelHeaders, rules));
      for (const o of orphans) {
        problems.push({ kind: 'invalid-headers-line', line: o.line, text: o.text.slice(0, 120) });
      }
    }
  }

  if (jsonOut) {
    console.log(JSON.stringify({ problems, readErrors }, null, 2));
    process.exit(problems.length || readErrors.length ? 1 : 0);
  }

  console.log('🛡️  Headers de segurança — vercel.json × public/_headers');

  if (readErrors.length) {
    console.error(`\n\x1b[31m[ERRO]\x1b[0m ${readErrors.length} arquivo(s) não puderam ser lidos:`);
    for (const e of readErrors) console.error(`  ${e}`);
  }

  if (problems.length === 0 && readErrors.length === 0) {
    console.log('\x1b[32m[OK]\x1b[0m Os 6 headers essenciais existem e os valores conferem.');
    process.exit(0);
  }

  if (problems.length === 0) process.exit(1);

  console.error(`\n\x1b[31m[FAIL]\x1b[0m ${problems.length} divergência(s):`);
  for (const p of problems) {
    if (p.kind === 'value-mismatch') {
      console.error(`  · ${p.header}: valor difere`);
      console.error(`      vercel.json    : ${p.vercel}…`);
      console.error(`      public/_headers: ${p.headersFile}…`);
    } else if (p.kind === 'invalid-headers-line') {
      console.error(`  · public/_headers:${p.line} linha inválida fora de regra: ${p.text}`);
    } else {
      console.error(`  · ${p.header}: ${p.kind}`);
    }
  }
  console.error(
    '\nComo resolver: edite os DOIS arquivos juntos e rode `node scripts/check-security-headers.mjs`.',
  );
  process.exit(1);
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('check-security-headers.mjs')
) {
  main();
}
