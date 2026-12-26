import { AlertTriangle } from 'lucide-react';
import { accessDeniedCopy, readAccessDeniedReason } from '@/lib/auth/access-redirect';

/**
 * Aviso do login quando o visitante foi desviado de rota protegida.
 * A mensagem vem de `location.state.accessDenied` (nao da URL), entao um
 * reload limpa o aviso. `app-access-denied` e' contrato e2e de guard.
 */
export function AccessDeniedNotice({ message }: { message: string }) {
  return (
    <div
      role="alert"
      data-testid="app-access-denied"
      className="flex items-start gap-3 rounded-[1.25rem] border border-amber-500/30 bg-amber-500/10 p-4 text-[13px] text-amber-100 backdrop-blur-xl"
    >
      <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

/** Monta o aviso a partir do `location.state`. Nao renderiza sem motivo. */
export function AccessDeniedNoticeFromState({ state }: { state: unknown }) {
  const message = accessDeniedCopy(readAccessDeniedReason(state));
  return message ? <AccessDeniedNotice message={message} /> : null;
}
