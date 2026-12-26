/**
 * Motivo pelo qual uma rota protegida mandou o visitante para /auth.
 * Lido de `location.state.accessDenied` — nao vai na URL, entao um reload
 * limpa o aviso em vez de deixar mensagem obsoleta na tela.
 */
export type AccessDeniedReason = 'insufficient_role' | 'unauthenticated';

export interface AccessDeniedState {
  accessDenied?: { reason?: AccessDeniedReason };
}

function isAccessDeniedReason(value: unknown): value is AccessDeniedReason {
  return value === 'insufficient_role' || value === 'unauthenticated';
}

function isAccessDeniedState(value: unknown): value is AccessDeniedState {
  return typeof value === 'object' && value !== null;
}

export function readAccessDeniedReason(state: unknown): AccessDeniedReason | null {
  if (!isAccessDeniedState(state)) return null;
  const reason = state.accessDenied?.reason;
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
