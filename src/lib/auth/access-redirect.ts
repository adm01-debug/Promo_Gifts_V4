/**
 * Motivo pelo qual uma rota protegida mandou o visitante para /auth.
 * Lido de `location.state.accessDenied` — nao vai na URL, entao um reload
 * limpa o aviso em vez de deixar mensagem obsoleta na tela.
 */
export type AccessDeniedReason = 'unauthenticated' | 'insufficient_role';

export interface AccessDeniedState {
  accessDenied?: { reason?: AccessDeniedReason };
}

function isAccessDeniedReason(value: unknown): value is AccessDeniedReason {
  return value === 'unauthenticated' || value === 'insufficient_role';
}

export function readAccessDeniedReason(state: unknown): AccessDeniedReason | null {
  if (!state || typeof state !== 'object') return null;
  const reason = (state as AccessDeniedState).accessDenied?.reason;
  return isAccessDeniedReason(reason) ? reason : null;
}

/** Texto exibido no login. `null` quando nao ha motivo a comunicar. */
export function accessDeniedCopy(reason: AccessDeniedReason | null): string | null {
  if (reason === 'unauthenticated') {
    return 'Sua sessao expirou ou voce ainda nao entrou. Entre para continuar de onde parou.';
  }
  if (reason === 'insufficient_role') {
    return 'Sua conta nao tem permissao para essa area. Entre com uma conta autorizada.';
  }
  return null;
}

/** Texto do aviso derivado do state da rota. `null` quando nao ha desvio. */
export function useAccessDeniedMessage(state: unknown): string | null {
  return accessDeniedCopy(readAccessDeniedReason(state));
}
