import { RBAC_ROUTES } from './route-matrix';
import type { RbacRouteEntry, RouteRole } from './route-matrix.types';

/** Resumo agregado para cards de overview. */
export function summarizeRoutes(routes: RbacRouteEntry[] = RBAC_ROUTES) {
  const byRole: Record<RouteRole, number> = { public: 0, authenticated: 0, admin: 0, dev: 0 };
  let mfa = 0;
  for (const r of routes) {
    byRole[r.role]++;
    if (r.mfaAal2) mfa++;
  }
  return { total: routes.length, byRole, mfa };
}

/**
 * Validação leve de consistência: rotas dev SEMPRE devem exigir AAL2
 * e usar o guard DevRoute. Retorna lista de inconsistências.
 */
export function findInconsistencies(routes: RbacRouteEntry[] = RBAC_ROUTES): string[] {
  const issues: string[] = [];
  for (const r of routes) {
    if (r.role === 'dev' && r.guard !== 'DevRoute') {
      issues.push(`${r.path}: role=dev mas guard=${r.guard}`);
    }
    if (r.role === 'dev' && !r.mfaAal2) {
      issues.push(`${r.path}: role=dev sem MFA/AAL2`);
    }
    if (r.role === 'admin' && !['AdminRoute', 'DevRoute'].includes(r.guard)) {
      issues.push(`${r.path}: role=admin mas guard=${r.guard}`);
    }
    if (r.role === 'admin' && !r.mfaAal2) {
      issues.push(`${r.path}: role=admin sem MFA/AAL2`);
    }
  }
  return issues;
}
