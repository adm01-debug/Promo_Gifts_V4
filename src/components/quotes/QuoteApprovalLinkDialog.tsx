/**
 * QuoteApprovalLinkDialog — gera e copia o link publico de aprovacao do orcamento.
 * O cliente abre /aprovacao/:token, ve valor e validade e aprova ou recusa sem login.
 */
import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Copy, Check, Link2, ExternalLink, Mail, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { quoteService } from '@/services/quoteService';
import { sendTransactionalEmail } from '@/hooks/common/useTransactionalEmail';
import { openWhatsAppShare } from '@/components/products/share/whatsapp';
import {
  CHAMPIONS_OWNERSHIP_DETAIL,
  CHAMPIONS_OWNERSHIP_MESSAGE,
  isChampionsOwnedQuoteStatus,
} from '@/lib/quotes/champions-ownership';
import { callQuotesLifecycle } from '@/lib/quotes/quotesLifecycleCall';

interface QuoteApprovalLinkDialogProps {
  quoteId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ApprovalLink {
  token: string;
  expires_at: string | null;
}

export function QuoteApprovalLinkDialog({
  quoteId,
  open,
  onOpenChange,
}: QuoteApprovalLinkDialogProps) {
  const [link, setLink] = useState<ApprovalLink | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientEmail, setClientEmail] = useState<string | null>(null);
  const [clientPhone, setClientPhone] = useState<string | null>(null);
  const [quoteNumber, setQuoteNumber] = useState<string>('');
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !quoteId) return;
    let cancelado = false;
    setLoading(true);
    setError(null);
    setCopied(false);
    setLink(null);
    // Decisão do dono (13/12/2026): link de aprovação por clique desligado
    // (RN-24: aprovação só por e-mail corporativo, registrada no Champions).
    if (isChampionsOwnedQuoteStatus('approved')) {
      setError(`${CHAMPIONS_OWNERSHIP_MESSAGE}. ${CHAMPIONS_OWNERSHIP_DETAIL}`);
      setLoading(false);
      return;
    }

    void (async () => {
      // create_quote_approval_link vem da migration 20261206160000 (aplicada em
      // producao em 06/12/2026) e agora tem tipo em types.ts.
      const { data, error: rpcError } = await callQuotesLifecycle<{ token?: string }>(
        'create_quote_approval_link',
        { _quote_id: quoteId },
      );
      if (cancelado) return;
      if (rpcError) {
        setError(
          rpcError.message.includes('not_allowed')
            ? 'Só o vendedor responsável ou a gestão pode gerar este link.'
            : 'Não foi possível gerar o link de aprovação. Tente novamente.',
        );
        setLoading(false);
        return;
      }
      const row = Array.isArray(data) ? data[0] : null;
      if (!row) {
        setError('Não foi possível gerar o link de aprovação. Tente novamente.');
        setLoading(false);
        return;
      }
      setLink({ token: row.token, expires_at: row.expires_at ?? null });
      setLoading(false);

      // Contato do cliente vem do Singu via CRM bridge; sem ele o envio fica
      // desabilitado e o vendedor usa o copiar link.
      void quoteService
        .fetchQuote(quoteId)
        .then((q) => {
          if (cancelado || !q) return;
          setClientEmail(q.client_email ?? null);
          setClientPhone(q.client_phone ?? null);
          setQuoteNumber(q.quote_number ?? '');
          setValidUntil(q.valid_until ?? null);
          setTotal(q.total ?? null);
        })
        .catch(() => undefined);
    })();

    return () => {
      cancelado = true;
    };
  }, [open, quoteId]);

  const url = link ? `${window.location.origin}/aprovacao/${link.token}` : '';

  const handleSendEmail = async () => {
    if (!url || !clientEmail) return;
    setSending(true);
    const result = await sendTransactionalEmail({
      event_type: 'quote_approval_link',
      recipient_email: clientEmail,
      recipient_name: undefined,
      data: {
        quote_number: quoteNumber,
        total,
        valid_until: validUntil,
        approval_url: url,
      },
    });
    setSending(false);
    if (result.success) {
      toast.success(`Link enviado para ${clientEmail}.`);
    } else {
      toast.error(result.error ?? 'Nao foi possivel enviar o e-mail. Use o copiar link.');
    }
  };

  const handleSendWhatsApp = () => {
    if (!url) return;
    const texto = `Ola! A cotacao ${quoteNumber} da Promo Brindes esta pronta para aprovacao. Aprove ou recuse por aqui: ${url}`;
    openWhatsAppShare({ message: texto, phone: clientPhone });
  };

  const handleCopy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Link copiado. Envie ao cliente por e-mail ou WhatsApp.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" /> Link de aprovação para o cliente
          </DialogTitle>
          <DialogDescription>
            O cliente vê o valor, a validade e aprova ou recusa sem criar conta. Você é avisado
            assim que ele responder.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Gerando link...
          </div>
        )}

        {!loading && error && <p className="py-6 text-sm text-destructive">{error}</p>}

        {!loading && link && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input value={url} readOnly onFocus={(e) => e.currentTarget.select()} />
              <Button variant="outline" size="icon" onClick={handleCopy} aria-label="Copiar link">
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            {link.expires_at && (
              <p className="text-xs text-muted-foreground">
                Link válido até {new Date(link.expires_at).toLocaleDateString('pt-BR')}.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSendEmail}
                disabled={!clientEmail || sending}
                title={clientEmail ? undefined : 'Cliente sem e-mail cadastrado'}
              >
                {sending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="mr-2 h-4 w-4" />
                )}
                {clientEmail ? `Enviar para ${clientEmail}` : 'Cliente sem e-mail'}
              </Button>
              <Button variant="outline" size="sm" onClick={handleSendWhatsApp} disabled={!url}>
                <MessageCircle className="mr-2 h-4 w-4" /> WhatsApp
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
            disabled={!url}
          >
            <ExternalLink className="mr-2 h-4 w-4" /> Abrir prévia
          </Button>
          <Button onClick={() => onOpenChange(false)}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
