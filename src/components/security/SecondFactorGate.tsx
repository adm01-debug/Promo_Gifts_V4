/**
 * Quem ligou o segundo fator por vontade própria informa o código ao entrar. Para
 * supervisor ou acima a cobrança continua nas áreas restritas (AdminRoute/DevRoute).
 */
import type { ReactNode } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { TotpCodeForm } from '@/components/security/TotpCodeForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { logger } from '@/lib/logger';

export function SecondFactorGate({ children }: { children: ReactNode }) {
  const { user, hasMFA, currentAAL, rolesLoaded, isSupervisorOrAbove, refreshAAL, signOut } =
    useAuth();

  if (!user || !hasMFA || currentAAL !== 'aal1' || (rolesLoaded && isSupervisorOrAbove)) {
    return <>{children}</>;
  }

  if (!rolesLoaded) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="sr-only">Conferindo o seu acesso</span>
      </div>
    );
  }

  const leave = () => {
    signOut().catch((err) => logger.warn('[mfa] falha ao sair', err));
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6">
        <h1 className="flex items-center gap-2 font-display text-xl font-bold">
          <ShieldCheck className="h-5 w-5 text-primary" />
          Verificação em duas etapas
        </h1>
        <p className="text-sm text-muted-foreground">
          Sua conta usa um segundo fator. Se você perdeu o acesso ao aplicativo autenticador, peça
          ao administrador para removê-lo.
        </p>
        <TotpCodeForm
          id="second-factor-gate-code"
          submitLabel="Entrar"
          onVerified={refreshAAL}
          secondary={
            <Button type="button" variant="ghost" onClick={leave}>
              Sair
            </Button>
          }
        />
      </div>
    </main>
  );
}
