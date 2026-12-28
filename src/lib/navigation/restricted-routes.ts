/**
 * SSOT — Rotas técnicas que só devem ser navegáveis por papel `dev`.
 *
 * Usado por:
 *  - Sidebar (já filtra por `devOnly` declarativo).
 *  - Breadcrumbs (esconde links técnicos para não-dev).
 *  - Command palettes / quick links que disparem navegação programática.
 *
 * IMPORTANTE: este helper é defesa-em-profundidade da UI. A autorização
 * real continua nas RLS policies + `DevRoute` no roteador.
 */

/** Prefixos de rota considerados "técnicas" (devOnly). */
export const DEV_ONLY_ROUTE_PREFIXES = [
  '/simulacao',
  '/admin/telemetria',
  '/admin/conexoes',
  '/admin/seguranca',
  '/admin/seguranca-acesso',
  '/admin/workflows',
  '/admin/prompts-ia',
  '/admin/validade-precos',
  '/admin/rate-limit',
  '/admin/diagnosticos',
  '/admin/login-attempts',
  '/admin/sessoes',
  '/admin/status',
  '/admin/rbac-rotas',
  '/admin/qa',
  '/admin/observabilidade',
  '/admin/infra-ops',
  '/admin/audit-suite',
  '/admin/saude-banco',
  // Telas que o roteador já monta sob `<DevRoute />` mas que faltavam aqui —
  // sem elas o sidebar/breadcrumb ofereciam ao gestor um link que caía em
  // `DevAccessDeniedPage`. Fonte da verdade é o guard do roteador.
  '/admin/badges-inteligencia',
  '/admin/ema-health',
  '/admin/v4-callbacks',
  '/admin/design-tokens',
  '/admin/client-performance',
  '/admin/external-db',
  '/admin/consumo-ia',
  '/admin/storage-test',
  '/admin/cloudflare-images',
  '/external-db-test',
] as const;

/** Prefixos `/admin/*` administrativos (não técnicos) — exigem `admin` ou `dev`. */
export const ADMIN_ONLY_ROUTE_PREFIXES = ['/admin/usuarios', '/admin/cadastros'] as const;

/**
 * Telas `/admin/*` cujo trabalho o banco só libera para admin (dev, admin ou manager).
 * Supervisor entra na área admin, mas não nestas: desde a migration
 * 20261224230000_is_admin_sem_supervisor ele não passa em `is_admin()`.
 * Evidência por item (policy/guard que recusa o supervisor):
 *  - /admin/usuarios/promover     edge manage-users `promote_role` exige admin (authz.ts)
 *  - /admin/frete                 freight_settings UPDATE `is_admin()`
 *  - /admin/item-fora-do-catalogo sourced_item_settings e sourced_item_cost_sellers: escrita `is_admin()`
 *  - /admin/plano-compra-ruptura  fn_rupture_gap_purchase / fn_rupture_confidence_audit: guard `is_admin()`
 *  - /admin/auditoria-propriedade ownership_audit_reports SELECT `is_admin()` OR `is_dev()`
 *  - /admin/video-variantes       video_variant_links INSERT/UPDATE/DELETE `is_admin()`
 *  - /admin/permissoes, /admin/role-permissoes  permissions/role_permissions: escrita só admin/dev
 */
export const IS_ADMIN_ROUTE_PREFIXES = [
  '/admin/usuarios/promover',
  '/admin/frete',
  '/admin/item-fora-do-catalogo',
  '/admin/plano-compra-ruptura',
  '/admin/auditoria-propriedade',
  '/admin/video-variantes',
  '/admin/permissoes',
  '/admin/role-permissoes',
] as const;

export function isStrictAdminPath(pathname: string): boolean {
  return IS_ADMIN_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isDevOnlyPath(pathname: string): boolean {
  return DEV_ONLY_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isAdminOnlyPath(pathname: string): boolean {
  if (isDevOnlyPath(pathname)) return true;
  // Rotas que NÃO são mais admin-only, mesmo estando sob /admin ou em prefixos protegidos
  const publicExceptions = ['/tendencias', '/inteligencia-comercial'];
  if (publicExceptions.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return false;
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return true;
  return ADMIN_ONLY_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Decide se um link/segmento de breadcrumb deve ser **navegável** para o
 * usuário atual. Retorna `false` para esconder o `href` (vira texto).
 */
export function canNavigateTo(
  pathname: string,
  opts: { isDev: boolean; isAdmin: boolean; isSupervisorOrAbove?: boolean },
): boolean {
  if (isDevOnlyPath(pathname)) return opts.isDev;
  if (isStrictAdminPath(pathname)) return opts.isAdmin || opts.isDev;
  // Área admin: supervisor ou acima (isAdmin sozinho quando o chamador não informa).
  if (isAdminOnlyPath(pathname)) return (opts.isSupervisorOrAbove ?? opts.isAdmin) || opts.isDev;
  return true;
}
