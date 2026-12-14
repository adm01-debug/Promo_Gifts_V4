/**
 * Guarda de papel nas rotas _admin_ e _técnicas_.
 *
 * Duas listas vivem em paralelo no sistema:
 *  - o **guard real** do roteador (`src/routes/admin-routes.tsx`), que decide
 *    quem entra (`AdminRoute` = admin/gestor + AAL2, `DevRoute` = dev + AAL2);
 *  - a **SSOT declarativa** de navegação (`restricted-routes.ts`), que esconde
 *    links no sidebar, breadcrumbs e command palette.
 *
 * Elas já divergiram: dez telas montadas sob `<DevRoute />` não constavam em
 * `DEV_ONLY_ROUTE_PREFIXES`, então o gestor via o link e caía em
 * `DevAccessDeniedPage`. Divergir no sentido inverso é pior — rota nova
 * registrada **fora** de qualquer bloco de guarda nasce sem papel nenhum e só
 * quem digitar a URL descobre. Este teste trava as duas pontas lendo o
 * arquivo-fonte; não renderiza componente (o que se quer guardar é a
 * colocação da `<Route>`, não o JSX de cada página).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  canNavigateTo,
  IS_ADMIN_ROUTE_PREFIXES,
  isAdminOnlyPath,
  isDevOnlyPath,
  isStrictAdminPath,
} from '@/lib/navigation/restricted-routes';

const ABRE_BLOCO = /^ {4}<Route element=\{<(AdminRoute|DevRoute) \/>\}>\s*$/;
const FECHA_BLOCO = /^ {4}<\/Route>\s*$/;
const ROTA_NA_LINHA = /<Route\s+path="([^"]+)"/;
const PATH_NA_LINHA = /^\s+path="([^"]+)"/;

type Guarda = 'admin' | 'dev' | 'nenhuma';

interface RotaRegistrada {
  path: string;
  guarda: Guarda;
  linha: number;
}

function rotasDe(arquivo: string): RotaRegistrada[] {
  const rotas: RotaRegistrada[] = [];
  let guarda: Guarda = 'nenhuma';
  readFileSync(arquivo, 'utf8')
    .split('\n')
    .forEach((linha, indice) => {
      const abre = ABRE_BLOCO.exec(linha);
      if (abre) guarda = abre[1] === 'AdminRoute' ? 'admin' : 'dev';
      const comPath = ROTA_NA_LINHA.exec(linha) ?? PATH_NA_LINHA.exec(linha);
      if (comPath) rotas.push({ path: comPath[1], guarda, linha: indice + 1 });
      if (FECHA_BLOCO.test(linha)) guarda = 'nenhuma';
    });
  return rotas;
}

const formatar = (rotas: RotaRegistrada[]) =>
  rotas.map((r) => `${r.path} (linha ${r.linha}, guarda: ${r.guarda})`);

describe('rotas administrativas e técnicas nascem com guarda de papel', () => {
  const admin = rotasDe('src/routes/admin-routes.tsx');
  const tools = rotasDe('src/routes/tools-routes.tsx');

  it('nenhuma rota /admin escapa dos blocos <AdminRoute /> e <DevRoute />', () => {
    const semGuarda = admin.filter((r) => r.path.startsWith('/admin') && r.guarda === 'nenhuma');
    expect(formatar(semGuarda)).toEqual([]);
  });

  it('/tendencias é a única tela de admin-routes.tsx fora de guarda (página de vendas)', () => {
    const semGuarda = admin.filter((r) => r.guarda === 'nenhuma');
    expect(semGuarda.map((r) => r.path)).toEqual(['/tendencias']);
  });

  it('toda rota sob <DevRoute /> é devOnly para a navegação', () => {
    const divergentes = admin.filter((r) => r.guarda === 'dev' && !isDevOnlyPath(r.path));
    expect(formatar(divergentes)).toEqual([]);
  });

  it('nenhuma rota sob <AdminRoute /> é devOnly para a navegação', () => {
    const divergentes = admin.filter((r) => r.guarda === 'admin' && isDevOnlyPath(r.path));
    expect(formatar(divergentes)).toEqual([]);
  });

  it('tools-routes.tsx: /simulacao sob <DevRoute /> e o resto liberado a usuário logado', () => {
    const sobDev = tools.filter((r) => r.guarda === 'dev');
    expect(sobDev.map((r) => r.path)).toEqual(['/simulacao']);
    const devOnlyForaDeGuard = tools.filter((r) => r.guarda !== 'dev' && isDevOnlyPath(r.path));
    expect(formatar(devOnlyForaDeGuard)).toEqual([]);
  });

  it('AdminRoute exige gestor e segundo fator; DevRoute exige papel dev e segundo fator', () => {
    const adminRoute = readFileSync('src/components/layout/AdminRoute.tsx', 'utf8');
    expect(adminRoute).toContain(
      'if (!canManage || (!isAdmin && isStrictAdminPath(location.pathname))) {',
    );
    expect(adminRoute).toContain('data-testid="app-access-denied"');
    expect(adminRoute).toContain('if (!hasMFA) {');
    expect(adminRoute).toContain("currentAAL !== 'aal2'");

    const devRoute = readFileSync('src/components/layout/DevRoute.tsx', 'utf8');
    expect(devRoute).toContain('if (!isDev) {');
    expect(devRoute).toContain('<DevAccessDeniedPage');
    expect(devRoute).toContain('if (isDev && !hasMFA) {');
    expect(devRoute).toContain("currentAAL !== 'aal2'");
  });

  it('a SSOT de navegação é coerente: devOnly vence adminOnly e bloqueia não-dev', () => {
    expect(isAdminOnlyPath('/admin/seguranca')).toBe(true);
    expect(canNavigateTo('/admin/seguranca', { isDev: false, isAdmin: true })).toBe(false);
    expect(canNavigateTo('/admin/seguranca', { isDev: true, isAdmin: false })).toBe(true);
    expect(canNavigateTo('/admin/usuarios', { isDev: false, isAdmin: true })).toBe(true);
    expect(canNavigateTo('/admin/usuarios', { isDev: false, isAdmin: false })).toBe(false);
    expect(canNavigateTo('/tendencias', { isDev: false, isAdmin: false })).toBe(true);
  });

  // Migration 20261224230000: supervisor não passa em is_admin(). Entra na área admin,
  // mas não nas telas que o banco só libera para admin.
  it('supervisor vê a área admin, mas não as telas que dependem de is_admin()', () => {
    const supervisor = { isDev: false, isAdmin: false, isSupervisorOrAbove: true };
    const adminRoles = { isDev: false, isAdmin: true, isSupervisorOrAbove: true };
    const vendedor = { isDev: false, isAdmin: false, isSupervisorOrAbove: false };
    for (const path of IS_ADMIN_ROUTE_PREFIXES) {
      expect(isStrictAdminPath(path)).toBe(true);
      expect(canNavigateTo(path, supervisor)).toBe(false);
      expect(canNavigateTo(path, adminRoles)).toBe(true);
      expect(canNavigateTo(path, vendedor)).toBe(false);
    }
    expect(canNavigateTo('/admin/usuarios', supervisor)).toBe(true);
    expect(canNavigateTo('/admin/limites-desconto', supervisor)).toBe(true);
    expect(canNavigateTo('/admin/usuarios', vendedor)).toBe(false);
  });
});