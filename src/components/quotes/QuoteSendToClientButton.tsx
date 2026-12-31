/**
 * "Enviar ao cliente": registra o envio do orçamento (WhatsApp ou e-mail) pela RPC
 * registrar_envio_orcamento e leva o status para "sent". Não gera link público — o
 * anexo e a mensagem vão pelo canal escolhido. O aviso orcamento.enviado@1 só sai
 * quando Champions e Singu publicarem a URL e ligarem o destino.
 */
import { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { quoteService } from '@/services/quoteService';
import { sanitizeError } from '@/lib/security/sanitize-error';
import type { QuoteStatus } from '@/types/quote';

const SENDABLE: readonly string[] = ['pending', 'sent', 'viewed'];
const CANAIS = [
  { valor: 'email', rotulo: 'E-mail' },
  { valor: 'whatsapp', rotulo: 'WhatsApp' },
] as const;

export function QuoteSendToClientButton({
  quoteId,
  status,
  onSent,
}: {
  quoteId: string;
  status: QuoteStatus | undefined;
  onSent?: () => void;
}) {
  const [enviando, setEnviando] = useState(false);
  if (!status || !SENDABLE.includes(status)) return null;

  const enviar = async (canal: 'email' | 'whatsapp') => {
    setEnviando(true);
    try {
      await quoteService.registrarEnvioAoCliente(quoteId, status, canal);
      toast.success(
        canal === 'whatsapp' ? 'Envio ao cliente registrado (WhatsApp).' : 'Envio ao cliente registrado (e-mail).',
      );
      onSent?.();
    } catch (err) {
      toast.error('Não foi possível registrar o envio.', { description: sanitizeError(err) });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-1">
      {CANAIS.map(({ valor, rotulo }) => (
        <Button
          key={valor}
          onClick={() => {
            enviar(valor).catch(() => undefined);
          }}
          disabled={enviando}
          data-testid={`quote-send-client-${valor}`}
          aria-label={`Registrar envio ao cliente por ${rotulo}`}
          className="h-6 gap-1.5 rounded-full px-2.5 text-[11px]"
        >
          {enviando ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3 w-3" aria-hidden="true" />
          )}
          {rotulo}
        </Button>
      ))}
    </span>
  );
}
