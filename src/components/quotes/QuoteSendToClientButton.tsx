/**
 * "Enviar ao cliente": manda o orçamento por WhatsApp (Zapp, com a mensagem pronta), por
 * e-mail ou pelos dois, e registra cada canal que saiu (`registrar_envio_orcamento`).
 * Não gera link público. Validade e cadência de follow-up entram quando
 * `enviar_orcamento_ao_cliente` (migration 20270103110000) estiver no banco.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Loader2, Mail, MessageCircle, Send } from 'lucide-react';
import { toast } from 'sonner';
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
import { Label } from '@/components/ui/label';
import { sendTransactionalEmail } from '@/hooks/common/useTransactionalEmail';
import type { Quote, QuoteItem } from '@/hooks/quotes';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { buildZappConversaUrl } from '@/lib/zapp-web';
import { quoteService } from '@/services/quoteService';

type Canal = 'email' | 'whatsapp';

const SENDABLE: readonly string[] = ['pending', 'sent', 'viewed'];
const MAX_ITENS_NA_MENSAGEM = 15;

const money = (v: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface QuoteSendToClientButtonProps {
  quote: Quote;
  /** Itens com os preços que o cliente vê (margem de negociação já aplicada). */
  items: QuoteItem[];
  onSent?: () => void;
}

function buildMessage(quote: Quote, items: QuoteItem[]): string {
  const lista = items
    .slice(0, MAX_ITENS_NA_MENSAGEM)
    .map((i) => `• ${i.quantity} x ${i.product_name}`);
  const resto = items.length - MAX_ITENS_NA_MENSAGEM;
  if (resto > 0) lista.push(`• e mais ${resto} itens`);
  return [
    `Olá${quote.client_name ? `, ${quote.client_name}` : ''}! Segue o orçamento ${quote.quote_number ?? ''} da Promo Brindes:`,
    ...lista,
    `Total: R$ ${money(quote.total || 0)}`,
    ...(quote.valid_until
      ? [`Válido até ${format(parseISO(quote.valid_until.slice(0, 10)), 'dd/MM/yyyy')}.`]
      : []),
    'Qualquer dúvida, estou à disposição.',
  ].join('\n');
}

export function QuoteSendToClientButton(props: QuoteSendToClientButtonProps) {
  const [open, setOpen] = useState(false);
  const { id, status } = props.quote;
  if (!id || !SENDABLE.includes(status)) return null;

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        data-testid="quote-send-client"
        className="h-6 gap-1.5 rounded-full px-2.5 text-[11px]"
      >
        <Send className="h-3 w-3" aria-hidden="true" />
        {status === 'pending' ? 'Enviar ao cliente' : 'Reenviar ao cliente'}
      </Button>
      {open && <QuoteSendDialog {...props} quoteId={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function QuoteSendDialog({
  quote,
  quoteId,
  items,
  onSent,
  onClose,
}: QuoteSendToClientButtonProps & { quoteId: string; onClose: () => void }) {
  const zappUrl = buildZappConversaUrl(quote.client_phone, {
    texto: buildMessage(quote, items),
    ref: quoteId,
  });
  const [canais, setCanais] = useState<Canal[]>(() => [
    ...(zappUrl ? (['whatsapp'] as const) : []),
    ...(quote.client_email ? (['email'] as const) : []),
  ]);
  const [enviando, setEnviando] = useState(false);

  const alternar = (canal: Canal, ligado: boolean) =>
    setCanais((prev) => (ligado ? [...prev, canal] : prev.filter((c) => c !== canal)));

  const mandarEmail = async (): Promise<boolean> => {
    if (!quote.client_email) return false;
    const { success } = await sendTransactionalEmail({
      event_type: 'quote_sent',
      recipient_email: quote.client_email,
      recipient_name: quote.client_name ?? undefined,
      data: {
        quote_number: quote.quote_number,
        total: money(quote.total || 0),
        valid_until: quote.valid_until ?? null,
      },
    });
    return success;
  };

  const enviar = async () => {
    // A aba precisa nascer no clique; depois de esperar o servidor o navegador a bloqueia.
    const aba = canais.includes('whatsapp') ? window.open('', '_blank') : null;
    if (canais.includes('whatsapp') && !aba) {
      toast.error('O navegador bloqueou a janela do WhatsApp. Libere pop-ups e tente de novo.');
      return;
    }
    const saiu: Canal[] = [];
    let registroFalhou: unknown = null;
    setEnviando(true);
    try {
      // Status primeiro: se o banco barrar (desconto, pedido mínimo), nada chega ao cliente.
      if (quote.status === 'pending') {
        await quoteService.updateQuoteStatus(quoteId, 'sent', { avisarCliente: false });
      }
      if (aba && zappUrl) {
        aba.opener = null;
        aba.location.href = zappUrl;
        saiu.push('whatsapp');
      }
      if (canais.includes('email')) {
        if (await mandarEmail()) saiu.push('email');
        else toast.error('O e-mail não saiu. Confira o endereço do cliente e tente de novo.');
      }
      // O registro e do fato ja ocorrido: uma falha aqui nao derruba o envio, mas e avisada.
      for (const canal of saiu) {
        try {
          await quoteService.registrarEnvioAoCliente(quoteId, canal);
        } catch (err) {
          registroFalhou = err;
        }
      }
      if (registroFalhou) {
        toast.error('A mensagem saiu, mas o envio não foi registrado.', {
          description: sanitizeError(registroFalhou),
        });
        onSent?.();
        onClose();
        return;
      }
      if (saiu.length > 0) {
        toast.success(
          saiu.includes('whatsapp')
            ? 'Envio registrado. Confira e envie a mensagem no Zapp.'
            : 'Orçamento enviado ao cliente por e-mail.',
        );
      }
      onSent?.();
      onClose();
    } catch (err) {
      if (saiu.length === 0) aba?.close();
      toast.error(
        saiu.length > 0
          ? 'A mensagem saiu, mas o envio não foi registrado.'
          : 'Não foi possível enviar o orçamento.',
        { description: sanitizeError(err) },
      );
      // Já chegou ao cliente: recarrega e fecha para não oferecer o mesmo envio de novo.
      if (saiu.length > 0) {
        onSent?.();
        onClose();
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !enviando && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar orçamento {quote.quote_number} ao cliente</DialogTitle>
          <DialogDescription>
            Total de R$ {money(quote.total || 0)}. O envio fica registrado no orçamento.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">Por onde enviar</legend>
          <Label className="flex items-center gap-2 font-normal" htmlFor="send-channel-whatsapp">
            <Checkbox
              id="send-channel-whatsapp"
              checked={canais.includes('whatsapp')}
              disabled={!zappUrl || enviando}
              onCheckedChange={(v) => alternar('whatsapp', v === true)}
            />
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {zappUrl ? `WhatsApp (${quote.client_phone})` : 'WhatsApp: cliente sem telefone'}
          </Label>
          <Label className="flex items-center gap-2 font-normal" htmlFor="send-channel-email">
            <Checkbox
              id="send-channel-email"
              checked={canais.includes('email')}
              disabled={!quote.client_email || enviando}
              onCheckedChange={(v) => alternar('email', v === true)}
            />
            <Mail className="h-4 w-4" aria-hidden="true" />
            {quote.client_email ? `E-mail (${quote.client_email})` : 'E-mail: cliente sem e-mail'}
          </Label>
          {canais.includes('whatsapp') && (
            <p className="text-xs text-muted-foreground">
              O Zapp abre com a mensagem pronta: confira e envie por lá.
            </p>
          )}
        </fieldset>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={enviando}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              enviar().catch(() => undefined);
            }}
            disabled={enviando || canais.length === 0}
          >
            {enviando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
