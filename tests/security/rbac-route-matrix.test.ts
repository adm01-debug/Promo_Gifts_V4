// tests/security/rbac-route-matrix.test.ts
// Guarda do gate `scripts/check-rbac-route-matrix.mjs` (anexo A linha 64).
// A matriz RBAC_ROUTES era documentacao sem verificacao: 79 rotas reais fora
// dela, 4 caminhos apontando para URL inexistente e guard/role divergentes.
// Estes testes travam o parser e as regras do gate, e exigem que o repo real
// continue consistente.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkMatrix,
  parseAppRoutes,
  parseMatrixRoutes,
} from '../../scripts/check-rbac-route-matrix.mjs';

const ROOT = process.cwd();

const entrada = (p: string, guard: string, role: string, mfaAal2 = false) => ({
  path: p,
  guard,
  role,
  mfaAal2,
});

describe('check-rbac-route-matrix ? regras', () => {
  it('matriz igual ao roteador nao gera erro', () => {
    const app = [{ path: '/dashboard', guard: 'ProtectedRoute' }];
    const matriz = [entrada('/dashboard', 'ProtectedRoute', 'authenticated')];
    expect(checkMatrix(app, matriz)).toEqual([]);
  });

  it('rota real ausente da matriz vira missing-route', () => {
    const app = [{ path: '/nova-tela', guard: 'ProtectedRoute' }];
    const erro = checkMatrix(app, []);
    expect(erro.map((e: { tipo: string }) => e.tipo)).toEqual(['missing-route']);
    expect(erro[0].detail).toContain('/nova-tela');
  });

  it('caminho na matriz que nao existe no roteador vira stale-path', () => {
    const erro = checkMatrix([], [entrada('/rota-que-nao-existe', 'ProtectedRoute', 'authenticated')]);
    expect(erro.map((e: { tipo: string }) => e.tipo)).toEqual(['stale-path']);
  });

  it('guard divergente e detectado', () => {
    const app = [{ path: '/admin/x', guard: 'DevRoute' }];
    const erro = checkMatrix(app, [entrada('/admin/x', 'AdminRoute', 'admin', true)]);
    expect(erro.some((e: { tipo: string }) => e.tipo === 'guard-mismatch')).toBe(true);
  });

  it('role incoerente com o guard e detectado', () => {
    const app = [{ path: '/admin/y', guard: 'AdminRoute' }];
    const erro = checkMatrix(app, [entrada('/admin/y', 'AdminRoute', 'authenticated', true)]);
    expect(erro.some((e: { tipo: string }) => e.tipo === 'guard-mismatch')).toBe(true);
  });

  it('role=dev exige DevRoute + MFA', () => {
    const app = [{ path: '/segredo', guard: 'DevRoute' }];
    const erro = checkMatrix(app, [entrada('/segredo', 'DevRoute', 'dev', false)]);
    expect(erro.some((e: { tipo: string }) => e.tipo === 'incoherent')).toBe(true);
  });

  it('harness de dev (__visual/__test/debug) e o catch-all ficam fora do gate', () => {
    const app = [
      { path: '/__visual/calendar', guard: 'public' },
      { path: '/__test/dialog', guard: 'public' },
      { path: '/debug/images', guard: 'public' },
      { path: '*', guard: 'public' },
    ];
    expect(checkMatrix(app, [])).toEqual([]);
  });
});

describe('check-rbac-route-matrix ? parser do JSX', () => {
  it('herda o guard do bloco externo mesmo com `>` dentro de {<Guard />}', () => {
    const src = `
      <Route element={<AdminRoute />}>
        <Route path="/admin/usuarios" element={<AdminUsuariosPage />} />
        <Route element={<DevRoute />}>
          <Route path="/admin/telemetria" element={<Telemetria />} />
        </Route>
        <Route path="/admin/qa" element={<QA />} />
      </Route>`;
    expect(parseAppRoutes(src, 'ProtectedRoute')).toEqual([
      { path: '/admin/usuarios', guard: 'AdminRoute', source: null },
      { path: '/admin/telemetria', guard: 'DevRoute', source: null },
      { path: '/admin/qa', guard: 'AdminRoute', source: null },
    ]);
  });

  it('le path entre aspas simples e normaliza barra final', () => {
    const src = `<Route path={'/lista/'} element={<Lista />} />`;
    expect(parseAppRoutes(src, 'ProtectedRoute')[0].path).toBe('/lista');
  });
});

describe('check-rbac-route-matrix ? repo real', () => {
  const arquivos: [string, string][] = [
    ['src/routes/public-routes.tsx', 'public'],
    ['src/routes/client-routes.tsx', 'ProtectedRoute'],
    ['src/routes/product-routes.tsx', 'ProtectedRoute'],
    ['src/routes/quote-routes.tsx', 'ProtectedRoute'],
    ['src/routes/crm-routes.tsx', 'ProtectedRoute'],
    ['src/routes/tools-routes.tsx', 'ProtectedRoute'],
    ['src/routes/admin-routes.tsx', 'ProtectedRoute'],
    ['src/routes/crm-routes.tsx', 'ProtectedRoute'],
  ];

  it('RBAC_ROUTES reflete exatamente o roteador de main', () => {
    const app = arquivos.flatMap(([rel, guard]) =>
      parseAppRoutes(fs.readFileSync(path.join(ROOT, rel), 'utf8'), guard),
    );
    const matriz = parseMatrixRoutes(
      fs.readFileSync(path.join(ROOT, 'src/lib/rbac/route-matrix.ts'), 'utf8'),
    );
    expect(matriz.length).toBeGreaterThan(100);
    expect(checkMatrix(app, matriz)).toEqual([]);
  });
});
