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
/** Telas exclusivas de quem tem `is_admin()` no banco (dev, admin ou manager). */
export const STRICT_ADMIN_ROUTE_PREFIXES = ['/admin/usuarios', '/admin/cadastros'] as const;

export const ADMIN_ONLY_ROUTE_PREFIXES = ['/admin/usuarios', '/admin/cadastros'] as const;

/** Telas de `/admin` abertas também ao papel `coordenador`: só a aprovação de desconto. */
const COORDENADOR_ROUTE_PREFIXES = ['/admin/aprovacoes-desconto'] as const;

export function isCoordenadorPath(pathname: string): boolean {
  return COORDENADOR_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Exige `is_admin()` no banco: supervisor nao entra, mesmo sendo da area admin. */
export function isStrictAdminPath(pathname: string): boolean {
  return STRICT_ADMIN_ROUTE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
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
  opts: { isDev: boolean; isAdmin: boolean },
): boolean {
  if (isDevOnlyPath(pathname)) return opts.isDev;
  if (isAdminOnlyPath(pathname)) return opts.isAdmin || opts.isDev;
  return true;
}
