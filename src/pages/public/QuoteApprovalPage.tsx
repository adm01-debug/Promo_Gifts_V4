/**
 * QuoteApprovalPage — portal público de aprovação de orçamento (/aprovar/:token).
 *
 * O cliente recebe o link por WhatsApp/e-mail, abre sem login, confere itens e
 * valores, e aprova com assinatura eletrônica (MP 2.200-2/2001: nome, documento
 * e hash do traço) ou recusa com motivo. Toda a escrita passa pelas RPCs
 * SECURITY DEFINER `get_quote_public_portal` / `sign_quote_response`.
 */
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, FileText, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { QuoteApprovalCard } from '@/components/quotes/QuoteApprovalCard';
import { QuoteSignaturePad } from '@/components/quotes/QuoteSignaturePad';
import { formatCurrency } from '@/lib/format';
import {
  sha256Hex,
  signQuoteResponse,
  useQuotePublicPortal,
} from '@/hooks/quotes/useQuotePublicPortal';
import {
  CHAMPIONS_CLIENT_RESPONSE_MESSAGE,
  isChampionsOwnedQuoteStatus,
} from '@/lib/quotes/champions-ownership';

type Mode = 'approve' | 'idle' | 'reject';

export default function QuoteApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const { data, loading, error, notFound, reload } = useQuotePublicPortal(token);
  const [mode, setMode] = useState<Mode>('idle');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const quoteNumber = data?.quote.quote_number ?? '—';
  const alreadyResponded = Boolean(data?.token.responded_at);
  // Decisão do dono (13/12/2026): aprovar/recusar por clique não vale — só por
  // e-mail corporativo (RN-24), registrado no Promo Champions. A página só mostra.
  const clickResponseOff = isChampionsOwnedQuoteStatus('approved');
  const canRespond = !alreadyResponded && !clickResponseOff;

  useEffect(() => {
    document.title = data ? `Orçamento ${quoteNumber} — Aprovação` : 'Aprovação de orçamento';
  }, [data, quoteNumber]);

  const total = useMemo(() => Number(data?.quote.total ?? 0), [data]);

  async function handleSign(payload: { name: string; document: string; signatureDataUrl: string }) {
    if (!token) return;
    setSubmitting(true);
    try {
      const signatureHash = await sha256Hex(payload.signatureDataUrl);
      const ok = await signQuoteResponse({
        token,
        response: 'approved',
        responseNotes: notes.trim() || undefined,
        signerName: payload.name,
        signerDocument: payload.document,
        signatureHash,
      });
      if (!ok) {
        toast.error('Este link já foi respondido ou expirou.');
      } else {
        toast.success('Orçamento aprovado. Obrigado!');
      }
      setMode('idle');
      await reload();
    } catch (err) {
      logger.error('[QuoteApprovalPage] falha ao aprovar', err);
      toast.error('Não foi possível registrar a aprovação.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReject() {
    if (!token) return;
    if (notes.trim().length < 5) {
      toast.error('Escreva o motivo da recusa (mínimo 5 caracteres).');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await signQuoteResponse({
        token,
        response: 'rejected',
        responseNotes: notes.trim(),
      });
      if (!ok) {
        toast.error('Este link já foi respondido ou expirou.');
      } else {
        toast.success('Resposta registrada.');
      }
      setMode('idle');
      await reload();
    } catch (err) {
      logger.error('[QuoteApprovalPage] falha ao recusar', err);
      toast.error('Não foi possível registrar a recusa.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-10 w-10 text-destructive" />}
        title="Não foi possível abrir o orçamento"
        description={error}
      />
    );
  }

  if (notFound || !data) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-10 w-10 text-muted-foreground" />}
        title="Link inválido ou expirado"
        description="Peça um novo link de aprovação ao seu vendedor."
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="h-4 w-4" /> Link seguro de aprovação
      </div>

      <QuoteApprovalCard
        quoteNumber={quoteNumber}
        clientName={data.quote.client_name}
        total={total}
        validUntil={data.quote.valid_until}
        status={data.quote.status}
        isResponded={alreadyResponded}
        onApprove={canRespond ? () => setMode('approve') : undefined}
        onReject={canRespond ? () => setMode('reject') : undefined}
      />

      {!alreadyResponded && clickResponseOff && (
        <p
          role="note"
          data-testid="quote-approval-email-only"
          className="text-sm text-muted-foreground"
        >
          {CHAMPIONS_CLIENT_RESPONSE_MESSAGE}
        </p>
      )}

      {alreadyResponded && <RespondedReceipt token={data.token} />}

      {data.items.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" /> Itens do orçamento
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y p-0">
            {data.items.map((item, index) => (
              <div
                key={`${item.product_sku ?? item.product_name}-${index}`}
                className="flex justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.product_name ?? 'Produto'}</p>
                  <p className="text-xs text-muted-foreground">
                    {[item.color_name, item.size_code].filter(Boolean).join(' · ')}
                    {item.has_personalization ? ' · com personalização' : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p>
                    {item.quantity ?? 0} × {formatCurrency(Number(item.unit_price ?? 0))}
                  </p>
                  <p className="font-medium">{formatCurrency(Number(item.subtotal ?? 0))}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {canRespond && mode === 'approve' && (
        <div className="space-y-3">
          <QuoteSignaturePad onSign={handleSign} isSubmitting={submitting} />
          <Button variant="ghost" size="sm" onClick={() => setMode('idle')} disabled={submitting}>
            Voltar
          </Button>
        </div>
      )}

      {canRespond && mode === 'reject' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recusar orçamento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Conte o motivo da recusa (preço, prazo, especificação...)"
              rows={4}
            />
            <div className="flex gap-2">
              <Button variant="destructive" onClick={handleReject} disabled={submitting}>
                {submitting ? 'Enviando...' : 'Confirmar recusa'}
              </Button>
              <Button variant="ghost" onClick={() => setMode('idle')} disabled={submitting}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function RespondedReceipt({
  token,
}: {
  token: {
    response: 'approved' | 'rejected' | null;
    responded_at: string | null;
    signer_name: string | null;
  };
}) {
  const approved = token.response === 'approved';
  return (
    <Card className={approved ? 'border-primary/40' : 'border-destructive/40'}>
      <CardContent className="flex items-start gap-3 pt-6 text-sm">
        {approved ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 text-primary" />
        ) : (
          <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />
        )}
        <div>
          <p className="font-medium">{approved ? 'Orçamento aprovado' : 'Orçamento recusado'}</p>
          <p className="mt-1 text-muted-foreground">
            Registrado em{' '}
            {token.responded_at ? new Date(token.responded_at).toLocaleString('pt-BR') : '—'}
            {token.signer_name ? ` por ${token.signer_name}` : ''}.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div
      className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center"
      data-testid="app-not-found"
    >
      {icon}
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
      <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Clock className="h-3 w-3" /> Os links de aprovação valem por 30 dias.
      </p>
    </div>
  );
}
