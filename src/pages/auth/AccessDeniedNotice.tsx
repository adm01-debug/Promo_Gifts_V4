import { AlertTriangle } from 'lucide-react';

/**
 * Aviso mostrado no login quando o visitante foi desviado de uma rota
 * protegida. O testid app-access-denied e' contrato de guard (e2e P0).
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
