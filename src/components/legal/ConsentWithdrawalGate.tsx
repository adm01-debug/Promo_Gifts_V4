/**
 * Quem retirou o aceite dos termos só entra aceitando de novo, antes de qualquer outra tela.
 * Falha na leitura avisa e oferece nova tentativa; só segura o acesso de quem este aparelho sabe
 * que retirou.
 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { SecondFactorGate } from '@/components/security/SecondFactorGate';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/contexts/AuthContext';
import { useConsentWithdrawal } from '@/hooks/legal/useConsentWithdrawal';
import { adotarRascunhosDoUsuario } from '@/hooks/quotes/draftOwner';
import { hasWithdrawalMarker } from '@/lib/legal/consentWithdrawal';
import { logger } from '@/lib/logger';

const READ_ERROR = 'Não foi possível conferir o seu aceite dos termos.';

function FullScreen({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6">{children}</div>
    </main>
  );
}

export function ConsentWithdrawalGate({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const userId = user?.id ?? null;
  const consent = useConsentWithdrawal(userId);
  const [checked, setChecked] = useState(false);

  // Layout effect: roda antes de qualquer tela protegida ler um rascunho.
  useLayoutEffect(() => {
    if (userId) adotarRascunhosDoUsuario(userId);
  }, [userId]);

  const leave = () => {
    signOut().catch((err) => logger.warn('[consent] falha ao sair', err));
  };

  const handleAccept = async () => {
    try {
      await consent.reaccept();
      toast.success('Aceite registrado. Obrigado!');
    } catch (err) {
      logger.error('[consent] falha ao registrar o novo aceite', err);
      toast.error('Não foi possível registrar o aceite. Tente novamente.');
    }
  };

  const retryButton = (
    <Button variant="outline" onClick={consent.retry} disabled={consent.retrying} className="gap-2">
      <RefreshCw className={consent.retrying ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
      Tentar novamente
    </Button>
  );

  if (consent.checking) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="sr-only">Conferindo o aceite dos termos</span>
      </div>
    );
  }

  if (consent.failed && userId && hasWithdrawalMarker(userId)) {
    return (
      <FullScreen>
        <p role="alert" className="text-sm">
          {READ_ERROR} Como você retirou o aceite neste aparelho, o acesso depende dessa
          conferência.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={leave}>
            Sair
          </Button>
          {retryButton}
        </div>
      </FullScreen>
    );
  }

  if (consent.withdrawn) {
    return (
      <FullScreen>
        <h1 className="font-display text-xl font-bold">Aceite dos termos</h1>
        <p className="text-sm text-muted-foreground">
          Você retirou o aceite. Para voltar a usar o sistema, aceite os{' '}
          <Link to="/termos" target="_blank" rel="noreferrer" className="underline">
            Termos de Uso
          </Link>{' '}
          e a{' '}
          <Link to="/privacidade" target="_blank" rel="noreferrer" className="underline">
            Política de Privacidade
          </Link>
          . Os seus dados continuam guardados.
        </p>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox
            checked={checked}
            onCheckedChange={(v) => setChecked(v === true)}
            className="mt-0.5"
          />
          <span>Li e aceito a versão vigente dos dois documentos.</span>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={leave}>
            Sair
          </Button>
          <Button onClick={handleAccept} disabled={!checked || consent.reaccepting}>
            {consent.reaccepting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Aceitar e continuar
          </Button>
        </div>
      </FullScreen>
    );
  }

  return (
    <>
      {consent.failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-center gap-3 border-b bg-destructive/10 p-2 text-sm print:hidden"
        >
          {READ_ERROR}
          {retryButton}
        </div>
      )}
      <SecondFactorGate>{children}</SecondFactorGate>
    </>
  );
}
