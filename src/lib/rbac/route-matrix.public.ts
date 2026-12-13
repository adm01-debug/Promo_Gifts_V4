import type { RbacRouteEntry } from './route-matrix.types';

/** Rotas públicas (sem guard). Parte da lista canônica em route-matrix.ts. */
export const RBAC_PUBLIC_ROUTES: RbacRouteEntry[] = [
  {
    path: '/login',
    label: 'Login',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/reset-password',
    label: 'Redefinir senha',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/approve/:token',
    label: 'Aprovação pública de orçamento',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/proposta/:token',
    label: 'Proposta pública',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/r/:code',
    label: 'Revista por cliente (link rastreado)',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/kit/:token',
    label: 'Kit público',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/dossie/:token',
    label: 'Dossiê público',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
  {
    path: '/auth/callback',
    label: 'Callback SSO',
    guard: 'public',
    role: 'public',
    mfaAal2: false,
    category: 'public',
  },
];
