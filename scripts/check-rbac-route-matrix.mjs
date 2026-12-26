#!/usr/bin/env node
/**
 * check-rbac-route-matrix.mjs ? gate de CI da matriz RBAC_ROUTES.
 *
 * Problema que este gate fecha: `src/lib/rbac/route-matrix.ts` ? a matriz
 * exibida em /admin/rbac-routes e usada para revisar quem entra em cada tela,
 * mas nada garantia que ela refletisse o roteador real. Rotas novas entravam
 * sem classificacao, rotas renomeadas deixavam a matriz apontando para URL
 * inexistente, e guard/role podiam divergir sem ninguem perceber.
 *
 * Regras (todas viram erro):
 *   stale-path      matriz cita caminho que nao existe no roteador
 *   missing-route   rota real (fora de harness dev) ausente da matriz
 *   guard-mismatch  guard da matriz diferente do guard que de fato protege a rota
 *   incoherent      role=dev sem DevRoute/MFA; role=admin sem AdminRoute|DevRoute/MFA
 *   duplicate       caminho repetido na matriz
 *
 * Rotas de harness (`/__test/*`, `/__visual/*`, `/debug/*`) e o catch-all `*`
 * sao ignorados: so existem em dev ou nao tem guard por desenho.
 *
 * Uso:
 *   node scripts/check-rbac-route-matrix.mjs            # gate (exit 1 se falhar)
 *   node scripts/check-rbac-route-matrix.mjs --json     # saida para maquina
 *   node scripts/check-rbac-route-matrix.mjs --emit     # imprime entradas TS faltantes
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

/** Guard default de cada arquivo de grupo, conforme montagem em AppRoutes.tsx. */
const ROUTE_FILES = [
  { file: 'src/routes/public-routes.tsx', defaultGuard: 'public' },
  { file: 'src/routes/client-routes.tsx', defaultGuard: 'ProtectedRoute' },
  { file: 'src/routes/product-routes.tsx', defaultGuard: 'ProtectedRoute' },
  { file: 'src/routes/quote-routes.tsx', defaultGuard: 'ProtectedRoute' },
  { file: 'src/routes/crm-routes.tsx', defaultGuard: 'ProtectedRoute' },
  { file: 'src/routes/tools-routes.tsx', defaultGuard: 'ProtectedRoute' },
  { file: 'src/routes/admin-routes.tsx', defaultGuard: 'ProtectedRoute' },
  // CRM interno (substituto do Bitrix24) - montado em AppRoutes sob ProtectedRoute
  { file: 'src/routes/crm-routes.tsx', defaultGuard: 'ProtectedRoute' },
];

const MATRIX_FILE = 'src/lib/rbac/route-matrix.ts';

const GUARD_TO_ROLE = {
  DevRoute: 'dev',
  AdminRoute: 'admin',
  ProtectedRoute: 'authenticated',
  public: 'public',
};

const IGNORED_PATH = /^(\*|.*\/\*|__test\/|__visual\/|debug\/)/;

function normalize(p) {
  if (p === '*') return p;
  const comBarra = p.startsWith('/') ? p : `/${p}`;
  return comBarra.length > 1 && comBarra.endsWith('/') ? comBarra.slice(0, -1) : comBarra;
}

function isIgnored(p) {
  if (p === '/') return false;
  const nu = p.replace(/^\//, '');
  return IGNORED_PATH.test(nu) || nu === '' || nu === '*';
}

/**
 * Tokeniza o JSX de rotas. Nao da para usar regex simples: `<Route element={<AdminRoute />}>`
 * tem um `>` dentro de chaves, e um match nao-guloso pararia ali. O scanner
 * percorre a string contando profundidade de `{}` para achar o `>` que fecha a tag.
 */
export function tokenizeRouteJsx(source) {
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    const abre = source.indexOf('<Route', i);
    const fecha = source.indexOf('</Route>', i);
    if (abre === -1 && fecha === -1) break;
    if (fecha !== -1 && (abre === -1 || fecha < abre)) {
      tokens.push({ tipo: 'fecha' });
      i = fecha + '</Route>'.length;
      continue;
    }
    let j = abre + '<Route'.length;
    let profundidade = 0;
    while (j < source.length) {
      const c = source[j];
      if (c === '{') profundidade += 1;
      else if (c === '}') profundidade -= 1;
      else if (c === '>' && profundidade === 0) break;
      j += 1;
    }
    const bruto = source.slice(abre, j + 1);
    tokens.push({ tipo: 'abre', bruto, autofecha: /\/\s*>$/.test(bruto) });
    i = j + 1;
  }
  return tokens;
}

export function parseAppRoutes(source, defaultGuard) {
  const out = [];
  const stack = [defaultGuard];
  for (const tok of tokenizeRouteJsx(source)) {
    if (tok.tipo === 'fecha') {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs = tok.bruto;
    const guardMatch = attrs.match(/element=\{<(\w+)\s*\/>\}/);
    const pathMatch = attrs.match(/path=(?:"([^"]+)"|\{'([^']+)'\})/);
    const guard = guardMatch ? guardMatch[1] : null;
    const rotaPath = pathMatch ? normalize(pathMatch[1] ?? pathMatch[2]) : null;

    if (rotaPath) {
      out.push({ path: rotaPath, guard: stack[stack.length - 1], source: null });
      continue;
    }
    if (guard && !tok.autofecha) stack.push(guard);
  }
  return out;
}

export function parseMatrixRoutes(source) {
  // Cada entrada comeca em `{` na indentacao da lista e tem path/label/guard/role.
  const blocos = source.split(/\n  \{\n/).slice(1);
  const out = [];
  for (const bloco of blocos) {
    const corpo = bloco.split(/\n  \},?/)[0];
    const p = corpo.match(/^\s*path: '([^']+)'/m);
    const g = corpo.match(/^\s*guard: '([^']+)'/m);
    const r = corpo.match(/^\s*role: '([^']+)'/m);
    const cat = corpo.match(/^\s*category:\s*'([^']+)'/m);
    const mfa = corpo.match(/^\s*mfaAal2:\s*(true|false)/m);
    if (!p || !g || !r) continue;
    out.push({
      path: normalize(p[1]),
      guard: g[1],
      role: r[1],
      category: cat ? cat[1] : null,
      mfaAal2: mfa ? mfa[1] === 'true' : false,
    });
  }
  return out;
}

export function checkMatrix(appRoutes, matrixRoutes) {
  const erros = [];
  const porPathApp = new Map();
  for (const r of appRoutes) {
    if (isIgnored(r.path)) continue;
    porPathApp.set(r.path, r);
  }
  const vistos = new Set();

  for (const m of matrixRoutes) {
    if (vistos.has(m.path)) erros.push({ tipo: 'duplicate', detail: `${m.path} aparece mais de uma vez` });
    vistos.add(m.path);

    const app = porPathApp.get(m.path);
    if (!app) {
      erros.push({ tipo: 'stale-path', detail: `${m.path}: nao existe no roteador` });
      continue;
    }
    if (app.guard !== m.guard) {
      erros.push({ tipo: 'guard-mismatch', detail: `${m.path}: matriz=${m.guard} roteador=${app.guard}` });
    }
    const roleEsperada = GUARD_TO_ROLE[app.guard];
    if (roleEsperada && m.role !== roleEsperada) {
      erros.push({ tipo: 'guard-mismatch', detail: `${m.path}: role=${m.role} mas guard=${app.guard} implica ${roleEsperada}` });
    }
    if (m.role === 'dev' && (!['DevRoute'].includes(m.guard) || !m.mfaAal2)) {
      erros.push({ tipo: 'incoherent', detail: `${m.path}: role=dev exige DevRoute + MFA/AAL2` });
    }
    if (m.role === 'admin' && (!['AdminRoute', 'DevRoute'].includes(m.guard) || !m.mfaAal2)) {
      erros.push({ tipo: 'incoherent', detail: `${m.path}: role=admin exige AdminRoute|DevRoute + MFA/AAL2` });
    }
  }
  for (const [p] of porPathApp) {
    if (!vistos.has(p)) erros.push({ tipo: 'missing-route', detail: `${p}: rota real ausente da matriz` });
  }
  return erros;
}

/** Entradas TS prontas para colar em RBAC_ROUTES (usado por --emit). */
export function emitMissingEntries(appRoutes, matrixRoutes) {
  const conhecidos = new Set(matrixRoutes.map((m) => m.path));
  const linhas = [];
  for (const r of appRoutes) {
    if (isIgnored(r.path) || conhecidos.has(r.path)) continue;
    conhecidos.add(r.path);
    const role = GUARD_TO_ROLE[r.guard] ?? 'authenticated';
    linhas.push({ ...r, role });
  }
  return linhas;
}

function lerArquivo(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) throw new Error(`arquivo esperado nao existe: ${rel}`);
  return fs.readFileSync(abs, 'utf8');
}

function main() {
  const args = process.argv.slice(2);
  const appRoutes = [];
  for (const { file, defaultGuard } of ROUTE_FILES) {
    let source;
    try {
      source = lerArquivo(file);
    } catch (e) {
      console.error(`ERRO: ${e.message}`);
      process.exit(1);
    }
    for (const r of parseAppRoutes(source, defaultGuard)) appRoutes.push({ ...r, source: file });
  }
  const matrixRoutes = parseMatrixRoutes(lerArquivo(MATRIX_FILE));

  if (args.includes('--emit')) {
    const faltando = emitMissingEntries(appRoutes, matrixRoutes);
    console.log(JSON.stringify(faltando, null, 2));
    return;
  }

  const erros = checkMatrix(appRoutes, matrixRoutes);
  if (args.includes('--json')) {
    console.log(JSON.stringify({ appRoutes: appRoutes.length, matrixRoutes: matrixRoutes.length, erros }, null, 2));
  } else {
    console.log(`rotas no roteador: ${appRoutes.length} | entradas na matriz: ${matrixRoutes.length}`);
    if (erros.length === 0) {
      console.log('OK: matriz RBAC_ROUTES reflete o roteador.');
    } else {
      for (const e of erros) console.log(`FALHA [${e.tipo}] ${e.detail}`);
      console.log(`\n${erros.length} inconsistencia(s). Matriz RBAC fora do roteador real.`);
    }
  }
  if (erros.length > 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
