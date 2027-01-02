#!/usr/bin/env node
/**
 * compare-edge-functions-commit — E103
 *
 * Compara o que está publicado em produção (Management API `list functions`)
 * com o último commit da `origin/main` que tocou cada função e TUDO o que ela
 * importa (importações locais diretas e indiretas, inclusive `_shared` e o
 * mapa de imports do `deno.json` da função/da árvore `supabase/functions`).
 *
 * Definição de "igual à main" (coordenador, 27/12/2026): a função foi publicada
 * depois do último commit dela e de tudo o que ela importa. Datas são
 * comparadas em UTC; publicação no mesmo instante do commit conta como
 * `atrasada`. Função só na main ou só na produção é apenas listada — nada é
 * publicado nem apagado por este script.
 *
 * Somente leitura: nenhuma chamada altera estado. A credencial vem de variável
 * de ambiente e nunca é impressa.
 *
 * Uso:
 *   node scripts/compare-edge-functions-commit.mjs
 *
 * Variáveis de ambiente:
 *   SUPABASE_ACCESS_TOKEN  — PAT da Management API (obrigatória; erro se ausente)
 *   SUPABASE_PROJECT_REF   — ref do projeto (padrão: doufsxqlfjyuvxuezpln)
 *
 * Saída: relatório textual com totais e uma linha por função; a última linha é
 * `RESUMO` em JSON (um objeto). Exit codes:
 *   0 — sem diferença (todas `igual`)
 *   1 — há diferença (`atrasada`, `só na main`, `só na produção`)
 *   2 — falha de leitura (credencial ausente/recusada, serviço indisponível,
 *       resposta inválida, lista publicada vazia, git indisponível)
 */
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';

export const EXIT_OK = 0;
export const EXIT_DIFF = 1;
export const EXIT_READ_ERROR = 2;
export const DEFAULT_PROJECT_REF = 'doufsxqlfjyuvxuezpln';
export const REF = 'origin/main';
export const FUNCTIONS_ROOT = 'supabase/functions';
const ENTRYPOINT_CANDIDATES = ['index.ts', 'main.ts', 'index.js', 'main.js'];

export class LeituraError extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'LeituraError';
  }
}

/**
 * Lista de slugs publicados extraída do JSON da Management API. Qualquer
 * formato diferente de um array de objetos com `slug` string não-vazio é
 * resposta inválida (nunca "sem diferença"). Lista vazia é falha explícita.
 */
export function parsePublishedFunctions(json) {
  if (!Array.isArray(json)) throw new LeituraError('resposta inválida: esperado array de funções publicadas');
  const items = [];
  for (const item of json) {
    if (!item || typeof item !== 'object' || typeof item.slug !== 'string' || item.slug.length === 0) {
      throw new LeituraError('resposta inválida: item sem slug');
    }
    items.push({ slug: item.slug, version: item.version ?? null, updatedAt: parsePublishedDate(item) });
  }
  if (items.length === 0) throw new LeituraError('lista publicada vazia (nada foi publicado ou a leitura não retornou funções)');
  return items;
}

/** A Management API devolve `updated_at` em milissegundos; tolera ISO e segundos. */
export function parsePublishedDate(item) {
  const raw = item.updated_at ?? item.updatedAt;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return new Date(raw > 1e11 ? raw : raw * 1000);
  }
  if (typeof raw === 'string' && raw.length > 0) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d;
  }
  throw new LeituraError(`resposta inválida: função ${item.slug} sem data de publicação válida`);
}

/** Normaliza data (string/Date/epoch) para Date em UTC; lança se inválida. */
export function toUtcDate(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) throw new LeituraError(`data inválida: ${String(value)}`);
  return d;
}

/** Extrai especificadores de import/export locais (relativos ou via import map). */
export function extractImportSpecifiers(source) {
  const specifiers = new Set();
  const limpo = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
  const padroes = [
    /(?:^|[^\w$])(?:import|export)\s+[\s\S]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /(?:^|[^\w$])import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /(?:^|[^\w$])import\s+['"]([^'"]+)['"]/g,
  ];
  for (const padrao of padroes) {
    padrao.lastIndex = 0;
    let m;
    while ((m = padrao.exec(limpo)) !== null) {
      if (m[1]) specifiers.add(m[1]);
    }
  }
  return [...specifiers];
}

function readDenoImports(repoDir, ref, dir) {
  const path = `${dir}/deno.json`;
  let raw;
  try {
    raw = execFileSync('git', ['show', `${ref}:${path}`], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return {};
  }
  try {
    const json = JSON.parse(raw);
    const imports = json.imports ?? json.importMap?.imports ?? {};
    return imports && typeof imports === 'object' ? imports : {};
  } catch {
    return {};
  }
}

/** Mapa de imports efetivo: deno.json da função sobrepõe o da árvore. */
export function buildImportMap(repoDir, ref, fnDir) {
  const raiz = readDenoImports(repoDir, ref, FUNCTIONS_ROOT);
  const funcao = fnDir && fnDir !== FUNCTIONS_ROOT ? readDenoImports(repoDir, ref, fnDir) : {};
  return { ...raiz, ...funcao };
}

function repoHasPath(repoDir, ref, path) {
  try {
    const out = execFileSync('git', ['cat-file', '-e', `${ref}:${path}`], { cwd: repoDir, stdio: 'ignore' });
    void out;
    return true;
  } catch {
    return false;
  }
}

function resolveFile(repoDir, ref, candidato) {
  const limpo = posix.normalize(candidato);
  if (limpo.startsWith('..') || !limpo.startsWith(`${FUNCTIONS_ROOT}/`)) return null;
  if (repoHasPath(repoDir, ref, limpo)) return limpo;
  return null;
}

/**
 * Resolve um especificador para um caminho do repo, ou null se externo (npm:,
 * jsr:, https:, node:, etc.). Suporta relativos e entradas do import map.
 */
export function resolveSpecifier(spec, fromFile, importMap, repoDir, ref) {
  if (spec.startsWith('.')) {
    const base = posix.join(posix.dirname(fromFile), spec);
    return resolveFile(repoDir, ref, base);
  }
  if (!importMap) return null;
  const alvo = importMap[spec];
  if (typeof alvo === 'string' && alvo) return resolveSpecifier(alvo, fromFile, null, repoDir, ref);
  for (const chave of Object.keys(importMap).sort((a, b) => b.length - a.length)) {
    if (spec === chave || spec.startsWith(`${chave}/`) || (chave.endsWith('/') && spec.startsWith(chave))) {
      const prefixo = chave.endsWith('/') ? chave : `${chave}/`;
      const resto = spec.slice(prefixo.length);
      const alvoBase = importMap[chave];
      if (typeof alvoBase === 'string' && (alvoBase.startsWith('.') || alvoBase.startsWith('/'))) {
        return resolveSpecifier(`${alvoBase.replace(/\/$/, '')}/${resto}`, fromFile, null, repoDir, ref);
      }
      return null;
    }
  }
  return null;
}

function listRepoFiles(repoDir, ref, dir) {
  let out;
  try {
    out = execFileSync('git', ['ls-tree', '-r', '--name-only', ref, '--', dir], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new LeituraError(`git ls-tree falhou: ${e.message ?? e}`);
  }
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}

function readBlob(repoDir, ref, path) {
  return execFileSync('git', ['show', `${ref}:${path}`], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Conjunto fechado de arquivos de uma função: entrada + importações diretas/indiretas. */
export function collectFunctionFiles(repoDir, ref, slug, options = {}) {
  const fnDir = `${FUNCTIONS_ROOT}/${slug}`;
  const importMap = options.importMap ?? buildImportMap(repoDir, ref, fnDir);
  const entry = ENTRYPOINT_CANDIDATES.map((n) => `${fnDir}/${n}`).find((p) => repoHasPath(repoDir, ref, p));
  if (!entry) throw new LeituraError(`função ${slug} sem arquivo de entrada na ${ref}`);
  const todos = listRepoFiles(repoDir, ref, fnDir);
  const visitados = new Set();
  const fila = [entry];
  while (fila.length > 0) {
    const arquivo = fila.shift();
    if (visitados.has(arquivo)) continue;
    visitados.add(arquivo);
    if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(arquivo)) continue;
    const fonte = readBlob(repoDir, ref, arquivo);
    for (const spec of extractImportSpecifiers(fonte)) {
      const destino = resolveSpecifier(spec, arquivo, importMap, repoDir, ref);
      if (destino && !visitados.has(destino)) fila.push(destino);
    }
  }
  // Arquivos do próprio diretório da função que não entram por import também são publicados.
  for (const f of todos) if (!/\.test\.(ts|tsx|js|jsx)$/.test(f)) visitados.add(f);
  return { entry, files: [...visitados].sort() };
}

/** Data do último commit na ref que tocou o conjunto de arquivos (UTC). */
export function lastCommitDate(repoDir, ref, files) {
  if (files.length === 0) return null;
  let out;
  try {
    out = execFileSync('git', ['log', '-1', '--format=%cI', ref, '--', ...files], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    throw new LeituraError(`git log falhou: ${e.message ?? e}`);
  }
  return out ? toUtcDate(out) : null;
}

/** Classifica uma função. `iguais` contam como atrasada (precisa ser posterior). */
export function classify(publishedAt, lastCommit) {
  if (!publishedAt) return 'atrasada';
  if (!lastCommit) return 'sem commit na main';
  return toUtcDate(publishedAt).getTime() > toUtcDate(lastCommit).getTime() ? 'igual' : 'atrasada';
}

export function listMainSlugs(repoDir, ref) {
  const dirs = execFileSync('git', ['ls-tree', '-d', '--name-only', ref, '--', `${FUNCTIONS_ROOT}/`], { cwd: repoDir, encoding: 'utf8' })
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((d) => posix.basename(d))
    .filter((s) => s !== '_shared' && s !== 'tests' && s !== 'node_modules');
  return dirs.sort();
}

/** Executa a comparação inteira. `publishedJson` já parseado; erros viram LeituraError. */
export function compare(repoDir, ref, publishedJson) {
  const published = parsePublishedFunctions(publishedJson);
  const porSlug = new Map(published.map((p) => [p.slug, p]));
  const mainSlugs = listMainSlugs(repoDir, ref);
  const resultado = [];
  const doisLados = mainSlugs.filter((s) => porSlug.has(s));
  for (const slug of doisLados) {
    const p = porSlug.get(slug);
    const { files } = collectFunctionFiles(repoDir, ref, slug);
    const commit = lastCommitDate(repoDir, ref, files);
    resultado.push({ slug, classe: classify(p.updatedAt, commit), publishedAt: p.updatedAt?.toISOString() ?? null, lastCommit: commit?.toISOString() ?? null, version: p.version, arquivos: files.length });
  }
  for (const slug of mainSlugs.filter((s) => !porSlug.has(s))) {
    const { files } = collectFunctionFiles(repoDir, ref, slug);
    resultado.push({ slug, classe: 'só na main', publishedAt: null, lastCommit: lastCommitDate(repoDir, ref, files)?.toISOString() ?? null, version: null, arquivos: files.length });
  }
  for (const p of published.filter((p) => !mainSlugs.includes(p.slug))) {
    resultado.push({ slug: p.slug, classe: 'só na produção', publishedAt: p.updatedAt?.toISOString() ?? null, lastCommit: null, version: p.version, arquivos: 0 });
  }
  const ordem = { atrasada: 0, 'só na main': 1, 'só na produção': 2, igual: 3 };
  resultado.sort((a, b) => ordem[a.classe] - ordem[b.classe] || a.slug.localeCompare(b.slug));
  const totais = { main: mainSlugs.length, producao: published.length, igual: 0, atrasada: 0, 'só na main': 0, 'só na produção': 0 };
  for (const r of resultado) totais[r.classe] += 1;
  const semDiferenca = totais.atrasada === 0 && totais['só na main'] === 0 && totais['só na produção'] === 0;
  return { resultado, totais, semDiferenca };
}

/** Junta os arquivos de cada função (não usado na classificação; util em diagnóstico). */
export function filesOf(repoDir, ref, slug) {
  return collectFunctionFiles(repoDir, ref, slug).files;
}

async function fetchPublished(token, projectRef, fetchImpl = fetch) {
  if (!token) throw new LeituraError('credencial ausente: defina SUPABASE_ACCESS_TOKEN');
  let resp;
  try {
    resp = await fetchImpl(`https://api.supabase.com/v1/projects/${projectRef}/functions`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
  } catch (e) {
    throw new LeituraError(`serviço indisponível: ${e.message ?? e}`);
  }
  if (resp.status === 401 || resp.status === 403) throw new LeituraError(`credencial recusada pela Management API (HTTP ${resp.status})`);
  if (!resp.ok) throw new LeituraError(`Management API respondeu HTTP ${resp.status}`);
  try {
    return await resp.json();
  } catch {
    throw new LeituraError('resposta inválida: corpo não é JSON');
  }
}

export function formatReport(comp, ref) {
  const linhas = [];
  linhas.push(`comparador=edge-functions-commit ref=${ref}`);
  linhas.push(`totais main=${comp.totais.main} producao=${comp.totais.producao} igual=${comp.totais.igual} atrasada=${comp.totais.atrasada} so_na_main=${comp.totais['só na main']} so_na_producao=${comp.totais['só na produção']}`);
  for (const r of comp.resultado) {
    linhas.push(`${r.classe} | ${r.slug} | publicado=${r.publishedAt ?? '-'} | commit=${r.lastCommit ?? '-'} | v=${r.version ?? '-'}`);
  }
  linhas.push(`RESUMO ${JSON.stringify({ ref, totais: comp.totais, semDiferenca: comp.semDiferenca })}`);
  return linhas.join('\n');
}

function refAtual(repoDir, ref) {
  try {
    return execFileSync('git', ['rev-parse', ref], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return null;
  }
}

async function main() {
  const repoDir = process.cwd();
  const ref = process.env.E103_REF || REF;
  const projectRef = process.env.SUPABASE_PROJECT_REF || DEFAULT_PROJECT_REF;
  try {
    const sha = refAtual(repoDir, ref);
    if (!sha) throw new LeituraError(`git não conseguiu resolver ${ref}`);
    const publishedJson = await fetchPublished(process.env.SUPABASE_ACCESS_TOKEN, projectRef);
    const comp = compare(repoDir, ref, publishedJson);
    process.stdout.write(`${formatReport(comp, ref)}\n`);
    process.stderr.write(`main ${ref} @ ${sha}\n`);
    process.exitCode = comp.semDiferenca ? EXIT_OK : EXIT_DIFF;
  } catch (e) {
    if (e instanceof LeituraError) {
      process.stderr.write(`ERRO DE LEITURA: ${e.message}\n`);
      process.exitCode = EXIT_READ_ERROR;
      return;
    }
    process.stderr.write(`ERRO DE LEITURA: ${e?.message ?? e}\n`);
    process.exitCode = EXIT_READ_ERROR;
  }
}

const isDirectRun = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isDirectRun) await main();
