/**
 * ConsentGate — bloqueia o app até o usuário aceitar a versão vigente dos Termos de Uso e da
 * Política de Privacidade (LGPD). Registra o aceite em `consent_logs` (imutável, RLS por
 * `user_id`) e desbloqueia na sequencia.
 *
 * Não é fechável por Esc/fora: o aceite é requisito para continuar. Se a leitura do registro
 * falhar (tabela ausente por migration retida, rede), o gate não aparece — quem decide é o
 * `useConsentGate`, que e fail-open.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useConsentGate } from '@/hooks/legal/useConsentGate';
import { CONSENT_LABELS } from '@/lib/legal/consent';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { logger } from '@/lib/logger';

const PATHS = { terms: '/termos', privacy: '/privacidade' } as const;

export function ConsentGate() {
  const { mustAccept, missing, accept, accepting } = useConsentGate();
  const [checked, setChecked] = useState(false);

  if (!mustAccept) return null;

  const handleAccept = async () => {
    try {
      await accept();
      setChecked(false);
      toast.success('Aceite registrado. Obrigado!');
    } catch (err) {
      logger.error('[ConsentGate] falha ao registrar o aceite', err);
      toast.error('Não foi possível registrar o aceite. Tente novamente.');
    }
  };

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent
        data-testid="consent-gate-dialog"
        className="sm:max-w-md"
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Aceite dos termos atualizados</DialogTitle>
          <DialogDescription>
            Para continuar usando o sistema você precisa aceitar a versão vigente de{' '}
            {missing.map((kind, i) => (
              <span key={kind}>
                {i > 0 ? ' e ' : ''}
                <Link to={PATHS[kind]} target="_blank" rel="noreferrer" className="underline">
                  {CONSENT_LABELS[kind]}
                </Link>
              </span>
            ))}
            .
          </DialogDescription>
        </DialogHeader>

        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox
            data-testid="consent-gate-checkbox"
            checked={checked}
            onCheckedChange={(v) => setChecked(v === true)}
            className="mt-0.5"
          />
          <span>
            Li e aceito a versão vigente dos documentos acima, incluindo o tratamento dos meus dados
            conforme a LGPD.
          </span>
        </label>

        <DialogFooter>
          <Button
            data-testid="consent-gate-accept"
            onClick={handleAccept}
            disabled={!checked || accepting}
          >
            {accepting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Aceitar e continuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
