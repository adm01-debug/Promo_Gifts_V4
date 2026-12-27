/**
 * "Enviar ao cliente": canal (WhatsApp, e-mail ou os dois), validade (só reduz)
 * e cadência de follow-up. O follow-up em si roda no Promo Champions.
 */
import { useState } from 'react';
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import type { Quote, QuoteItem } from '@/hooks/quotes';
import { sendTransactionalEmail } from '@/hooks/common/useTransactionalEmail';
import {
  mirrorQuoteToChampions,
  type SendChannel,
  sendQuoteToClient,
  useChampionsCadences,
} from '@/hooks/quotes/useSendQuoteToClient';
import { buildZappConversaUrl } from '@/lib/zapp-web';
import { sanitizeMessage } from '@/lib/security/sanitize-message';

const DEFAULT_CADENCE = 'padrao';
const SENDABLE = ['pending', 'sent', 'viewed'];

const money = (v: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso: string) => format(parseISO(iso), 'dd/MM/yyyy');

interface QuoteSendToClientButtonProps {
  quote: Quote;
  /** Itens com os preços que o cliente vê (margem de negociação já aplicada). */
  items: QuoteItem[];
  onSent: (patch: Partial<Quote>) => void;
}

function itemTotal(item: QuoteItem): number {
  const personalization = (item.personalizations ?? []).reduce(
    (sum, p) => sum + (p.total_cost || 0),
    0,
  );
  return item.quantity * item.unit_price + personalization;
}

function buildMessage(quote: Quote, items: QuoteItem[], validUntil: string | null): string {
  const list = items.slice(0, 15).map((i) => `• ${i.quantity} x ${i.product_name}`);
  if (items.length > 15) list.push(`• e mais ${items.length - 15} itens`);
  return [
    `Olá${quote.client_name ? `, ${quote.client_name}` : ''}! Segue o orçamento ${quote.quote_number ?? ''} da Promo Brindes:`,
    ...list,
    `Total: R$ ${money(quote.total || 0)}`,
    ...(validUntil ? [`Válido até ${day(validUntil)}.`] : []),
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
  const { profile } = useAuth();
  const [cadenceId, setCadenceId] = useState(DEFAULT_CADENCE);
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const cadences = useChampionsCadences();

  const currentValidity = quote.valid_until?.slice(0, 10) ?? null;
  const daysLeft = currentValidity
    ? Math.max(0, differenceInCalendarDays(parseISO(currentValidity), new Date()))
    : 0;
  const validityOptions = currentValidity
    ? // a proposta vale no máximo 7 dias; o teto só protege de data antiga muito longa
      Array.from({ length: Math.min(daysLeft, 30) + 1 }, (_, i) =>
        format(subDays(parseISO(currentValidity), i), 'yyyy-MM-dd'),
      )
    : [];
  const effectiveValidity = validUntil ?? currentValidity;
  const message = buildMessage(quote, items, effectiveValidity);
  const zappUrl = buildZappConversaUrl(quote.client_phone, { texto: message, ref: quoteId });

  const [channels, setChannels] = useState<SendChannel[]>(() => [
    ...(zappUrl ? (['whatsapp'] as const) : []),
    ...(quote.client_email ? (['email'] as const) : []),
  ]);

  const toggle = (channel: SendChannel, on: boolean) =>
    setChannels((prev) => (on ? [...prev, channel] : prev.filter((c) => c !== channel)));

  const send = async () => {
    const input = {
      quoteId,
      channels,
      cadence: cadences.data?.find((c) => c.id === cadenceId) ?? null,
      validUntil,
    };
    // A aba precisa nascer no clique; depois de esperar o servidor o navegador a bloqueia.
    const tab = channels.includes('whatsapp') ? window.open('', '_blank') : null;
    let dispatched = false;
    setSending(true);
    try {
      await sendQuoteToClient(input, true);

      let delivered = channels;
      if (channels.includes('whatsapp')) {
        if (tab && zappUrl) {
          tab.opener = null;
          tab.location.href = zappUrl;
        } else {
          delivered = delivered.filter((c) => c !== 'whatsapp');
          toast.error('O navegador bloqueou a janela do WhatsApp. Libere pop-ups e tente de novo.');
        }
      }
      if (channels.includes('email') && quote.client_email) {
        const mail = await sendTransactionalEmail({
          event_type: 'quote_sent',
          recipient_email: quote.client_email,
          recipient_name: quote.client_name ?? undefined,
          data: {
            quote_number: quote.quote_number,
            total: money(quote.total || 0),
            valid_until: effectiveValidity ? day(effectiveValidity) : null,
            seller_name: profile?.full_name ?? null,
            items: items.map((i) => ({
              name: i.product_name,
              quantity: i.quantity,
              total: money(itemTotal(i)),
            })),
          },
        });
        if (!mail.success) {
          delivered = delivered.filter((c) => c !== 'email');
          toast.error('O e-mail não saiu. Confira o endereço do cliente e tente de novo.');
        }
      }
      if (delivered.length === 0) return;

      dispatched = true;
      const record = { ...input, channels: delivered };
      // A mensagem já saiu: vale insistir uma vez antes de dizer que o registro falhou.
      const result = await sendQuoteToClient(record).catch(() => sendQuoteToClient(record));
      onSent({
        status: quote.status === 'pending' ? 'sent' : quote.status,
        valid_until: effectiveValidity ?? undefined,
      });
      onClose();
      const mirrored = await mirrorQuoteToChampions(quoteId);
      if (!mirrored) {
        toast.warning('O Champions não recebeu a cópia do orçamento', {
          description:
            'O envio ao cliente está registrado. Use “Enviar aos CRMs” para repetir a cópia.',
        });
      }
      if (result.aviso_champions === 'sem_empresa') {
        toast.warning('Envio registrado, mas sem follow-up', {
          description:
            'O orçamento não tem empresa do cadastro. Vincule a empresa e envie de novo.',
        });
      } else {
        toast.success('Orçamento enviado ao cliente', {
          description:
            result.aviso_champions === 'guardado'
              ? 'O aviso ao Champions ficou guardado e sai quando a ligação entre os sistemas for ativada.'
              : 'O follow-up segue no Champions.',
        });
      }
    } catch (err) {
      if (!dispatched) tab?.close();
      toast.error(
        dispatched ? 'A mensagem saiu, mas o envio não foi registrado' : 'Envio não concluído',
        {
          description: sanitizeMessage(err, { fallback: 'Tente novamente em instantes.' }),
        },
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !sending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar orçamento {quote.quote_number} ao cliente</DialogTitle>
          <DialogDescription>
            Total de R$ {money(quote.total || 0)}. O envio fica registrado e o follow-up segue no
            Champions.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">Por onde enviar</legend>
            <Label className="flex items-center gap-2 font-normal" htmlFor="send-channel-whatsapp">
              <Checkbox
                id="send-channel-whatsapp"
                checked={channels.includes('whatsapp')}
                disabled={!zappUrl || sending}
                onCheckedChange={(v) => toggle('whatsapp', v === true)}
              />
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              {zappUrl ? `WhatsApp (${quote.client_phone})` : 'WhatsApp: cliente sem telefone'}
            </Label>
            <Label className="flex items-center gap-2 font-normal" htmlFor="send-channel-email">
              <Checkbox
                id="send-channel-email"
                checked={channels.includes('email')}
                disabled={!quote.client_email || sending}
                onCheckedChange={(v) => toggle('email', v === true)}
              />
              <Mail className="h-4 w-4" aria-hidden="true" />
              {quote.client_email ? `E-mail (${quote.client_email})` : 'E-mail: cliente sem e-mail'}
            </Label>
            {channels.includes('whatsapp') && (
              <p className="text-xs text-muted-foreground">
                O Zapp abre com a mensagem pronta: confira e envie por lá.
              </p>
            )}
          </fieldset>

          {effectiveValidity && (
            <div className="space-y-1.5">
              <Label htmlFor="send-validity">Validade</Label>
              <Select
                value={effectiveValidity}
                onValueChange={(v) => setValidUntil(v === currentValidity ? null : v)}
                disabled={sending}
              >
                <SelectTrigger id="send-validity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {validityOptions.map((d) => (
                    <SelectItem key={d} value={d}>
                      até {day(d)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="send-cadence">Cadência de follow-up</Label>
            <Select value={cadenceId} onValueChange={setCadenceId} disabled={sending}>
              <SelectTrigger id="send-cadence">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={DEFAULT_CADENCE}>Padrão da casa</SelectItem>
                {(cadences.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                    {c.passos > 0 && ` (${c.passos} toques)`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {cadences.isLoading && (
              <p className="text-xs text-muted-foreground">Buscando as cadências…</p>
            )}
            {cadences.isError && (
              <p className="text-xs text-muted-foreground">
                Não foi possível buscar as cadências do Champions. O envio segue com a padrão.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              void send();
            }}
            disabled={sending || channels.length === 0}
          >
            {sending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
