import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { QuoteSignaturePad } from '@/components/quotes/QuoteSignaturePad';
import {
  CHAMPIONS_CLIENT_RESPONSE_MESSAGE,
  isChampionsOwnedQuoteStatus,
} from '@/lib/quotes/champions-ownership';
import { formatCurrency } from '@/lib/format';
import {
  useMarkQuoteViewed,
  usePublicQuote,
  useRespondPublicQuote,
  useSignPublicQuote,
  type PublicQuotePayload,
} from '@/hooks/quotes/usePublicQuoteApproval';

/**
 * Portal público de aprovação de orçamento — `/aprovacao/:token`.
 *
 * Acessível sem login (rota em `public-routes`). Todo o estado vem do banco:
 * o cliente não consegue aprovar duas vezes porque `submit_quote_response`
 * exige `status='active'` e `responded_at IS NULL`.
 */
export default function PublicQuoteApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading, isError } = usePublicQuote(token);
  // Registra a primeira abertura do link — alimenta o badge e o funil "Visualizado".
  useMarkQuoteViewed(token, Boolean(data));

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <InvalidLink
        title="Não foi possível abrir a proposta"
        description="Ocorreu uma falha de conexão. Verifique sua internet e recarregue a página."
      />
    );
  }

  if (!data) {
    return (
      <InvalidLink
        title="Link inválido ou expirado"
        description="Este link de aprovação não existe mais ou passou do prazo de validade. Peça um novo link ao seu vendedor."
      />
    );
  }

  return <QuotePortal token={token!} payload={data} />;
}

function InvalidLink({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
      <AlertTriangle className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function QuotePortal({ token, payload }: { token: string; payload: PublicQuotePayload }) {
  const { token: t, quote } = payload;
  const alreadyAnswered = t.status !== 'active' || Boolean(t.responded_at);
  const signed = !!t.signed_at;

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Proposta comercial</p>
        <h1 className="text-xl font-semibold">Orçamento #{quote.quote_number}</h1>
        <p className="text-sm text-muted-foreground">Para {quote.client_name}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          {quote.valid_until && (
            <Badge variant="outline" className="gap-1">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Válida até {formatDate(quote.valid_until)}
            </Badge>
          )}
          {quote.estimated_delivery_days !== null && (
            <Badge variant="secondary">Entrega em ~{quote.estimated_delivery_days} dias</Badge>
          )}
          {alreadyAnswered && t.response === 'approved' && (
            <Badge className="gap-1 bg-emerald-600">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Aprovada
            </Badge>
          )}
          {alreadyAnswered && t.response === 'rejected' && (
            <Badge variant="destructive" className="gap-1">
              <XCircle className="h-3 w-3" aria-hidden="true" /> Recusada
            </Badge>
          )}
        </div>
      </header>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Itens</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {quote.items.length === 0 && (
            <p className="text-sm text-muted-foreground">Esta proposta não possui itens.</p>
          )}
          {quote.items.map((item) => (
            <div key={item.id} className="flex gap-3 border-b border-border/50 pb-3 last:border-0">
              {item.product_image_url && (
                <img
                  src={item.product_image_url}
                  alt={item.product_name}
                  loading="lazy"
                  className="h-16 w-16 rounded-md border object-contain"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-tight">{item.product_name}</p>
                {item.product_sku && (
                  <p className="text-xs text-muted-foreground">{item.product_sku}</p>
                )}
                {item.has_personalization && (
                  <Badge variant="outline" className="mt-1 text-[10px]">
                    Personalizado
                  </Badge>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.quantity} × {formatCurrency(item.unit_price)}
                </p>
              </div>
              <p className="text-sm font-semibold">{formatCurrency(item.subtotal)}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-1.5 pt-4 text-sm">
          <Row label="Subtotal" value={quote.subtotal} />
          {!!quote.discount_amount && <Row label="Desconto" value={-quote.discount_amount} />}
          {!!quote.shipping_cost && <Row label="Frete" value={quote.shipping_cost} />}
          {!!quote.tax_amount && <Row label="Impostos" value={quote.tax_amount} />}
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <span>Total</span>
            <span>{formatCurrency(quote.total ?? 0)}</span>
          </div>
          {quote.payment_terms && (
            <p className="pt-2 text-xs text-muted-foreground">
              <strong>Pagamento:</strong> {quote.payment_terms}
            </p>
          )}
          {quote.delivery_terms && (
            <p className="text-xs text-muted-foreground">
              <strong>Entrega:</strong> {quote.delivery_terms}
            </p>
          )}
          {quote.notes && <p className="pt-1 text-xs text-muted-foreground">{quote.notes}</p>}
        </CardContent>
      </Card>

      {alreadyAnswered ? (
        <AnsweredPanel payload={payload} />
      ) : (
        <ResponsePanel token={token} signed={signed} signerName={t.signer_name} />
      )}
    </div>
  );
}

function AnsweredPanel({ payload }: { payload: PublicQuotePayload }) {
  const { token: t } = payload;
  return (
    <Card className="border-dashed">
      <CardContent className="space-y-1 pt-4 text-sm">
        <p className="font-medium">
          {t.response === 'approved'
            ? 'Você aprovou esta proposta.'
            : t.response === 'rejected'
              ? 'Você recusou esta proposta.'
              : // Link revogado pelo vendedor: não houve resposta do cliente.
                'Este link não aceita mais resposta.'}
        </p>
        {t.responded_at && (
          <p className="text-xs text-muted-foreground">Em {formatDateTime(t.responded_at)}</p>
        )}
        {t.signer_name && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Assinada eletronicamente por {t.signer_name}
          </p>
        )}
        {t.response_notes && (
          <p className="whitespace-pre-wrap pt-1 text-xs text-muted-foreground">
            Observação: {t.response_notes}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ResponsePanel({
  token,
  signed,
  signerName,
}: {
  token: string;
  signed: boolean;
  signerName: string | null;
}) {
  const [showSignature, setShowSignature] = useState(false);
  const [notes, setNotes] = useState('');
  const sign = useSignPublicQuote(token);
  const respond = useRespondPublicQuote(token);

  const pending = sign.isPending || respond.isPending;
  const needsSignature = !signed;

  // Decisão do dono (13/12/2026, RN-24): o cliente não aprova por clique no
  // Gifts — a aprovação vale só por e-mail corporativo e é registrada no Promo
  // Champions. `useRespondPublicQuote` recusa a escrita com o mesmo guarda,
  // então exibir os botões prometeria algo que o servidor recusa.
  if (isChampionsOwnedQuoteStatus('approved')) {
    return (
      <Card className="border-dashed">
        <CardContent className="space-y-1 pt-4 text-sm">
          <p className="font-medium">Como responder esta proposta</p>
          <p className="text-muted-foreground">{CHAMPIONS_CLIENT_RESPONSE_MESSAGE}</p>
        </CardContent>
      </Card>
    );
  }

  const handleSign = async (data: { name: string; document: string }) => {
    await sign.mutateAsync({ name: data.name, document: data.document });
    setShowSignature(false);
  };

  const handleRespond = (response: 'approved' | 'rejected') => {
    respond.mutate({ response, notes: notes.trim() || undefined });
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Aprovar proposta</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {signed ? (
          <p className="flex items-center gap-1.5 text-sm text-emerald-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Assinatura registrada por {signerName ?? 'você'}.
          </p>
        ) : showSignature ? (
          <QuoteSignaturePad onSign={handleSign} isSubmitting={sign.isPending} />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setShowSignature(true)} disabled={pending}>
              Assinar eletronicamente
            </Button>
            {/* A assinatura é opcional para REJEITAR — exigir assinatura para
                recusar travaria o cliente sem motivo. */}
          </div>
        )}

        <Textarea
          placeholder="Observações (opcional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          disabled={pending}
        />

        {(sign.isError || respond.isError) && (
          <p className="text-xs text-destructive">
            Não foi possível registrar. Recarregue a página e tente novamente.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => handleRespond('approved')}
            // Sem assinatura o "aprovado" não tem prova — o banco aceitaria,
            // mas a regra de negócio exige identificação do aprovador.
            disabled={pending || needsSignature}
            title={needsSignature ? 'Assine a proposta antes de aprovar' : undefined}
          >
            {respond.isPending && (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Aprovar proposta
          </Button>
          <Button variant="outline" onClick={() => handleRespond('rejected')} disabled={pending}>
            Recusar
          </Button>
        </div>
        {needsSignature && (
          <p className="text-xs text-muted-foreground">
            A assinatura eletrônica (MP 2.200-2/2001) é exigida para aprovar.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: number | null }) {
  if (value === null) return null;
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span>{formatCurrency(value)}</span>
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('pt-BR');
}

export { formatDate as __formatDateForTest };
