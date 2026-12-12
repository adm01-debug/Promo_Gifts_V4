/**
 * QuoteApprovalPage — pagina publica (/aprovacao/:token) onde o cliente aprova
 * ou recusa o orcamento sem precisar de login. O vendedor e notificado pelo banco.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import {
  useQuoteApproval,
  describeApprovalError,
} from '@/hooks/quotes/useQuoteApprovalPublic';
import { formatCurrency } from '@/lib/format';

function BrandHeader() {
  return (
    <div className="mb-6 text-center">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">Promo Brindes</p>
      <h1 className="mt-1 text-lg font-semibold">Aprovação de orçamento</h1>
    </div>
  );
}

export default function QuoteApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const { summary, isLoading, error, registerView, respond, isResponding, responseError } =
    useQuoteApproval(token);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (summary) registerView();
  }, [summary, registerView]);

  const jaRespondeu = !!summary?.responded_at;
  const expirado =
    !jaRespondeu && !!summary?.expires_at && new Date(summary.expires_at).getTime() < Date.now();

  const handleRespond = (response: 'approved' | 'rejected') => {
    void respond({ response, notes: notes.trim() || undefined });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-2xl">
        <BrandHeader />

        {isLoading && (
          <Card>
            <CardContent className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" /> Carregando orçamento...
            </CardContent>
          </Card>
        )}

        {!isLoading && error && (
          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-5 w-5 text-destructive" /> Link indisponível
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {describeApprovalError(error)}
            </CardContent>
          </Card>
        )}

        {!isLoading && summary && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Orçamento {summary.quote_number ?? '—'}
              </CardTitle>
              {summary.client_name && (
                <p className="text-sm text-muted-foreground">Para: {summary.client_name}</p>
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-lg bg-muted/60 p-4">
                <p className="text-xs text-muted-foreground">Valor total</p>
                <p className="text-3xl font-semibold tabular-nums text-primary">
                  {formatCurrency(summary.total ?? 0)}
                </p>
                {summary.quote_valid_until && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Condições válidas até{' '}
                    {new Date(`${summary.quote_valid_until}T12:00:00`).toLocaleDateString('pt-BR')}
                  </p>
                )}
              </div>

              {summary.seller_name && (
                <p className="text-sm text-muted-foreground">
                  Vendedor responsável: <span className="text-foreground">{summary.seller_name}</span>
                </p>
              )}

              {jaRespondeu ? (
                <div className="rounded-lg border p-4">
                  {summary.response === 'approved' ? (
                    <p className="flex items-center gap-2 font-medium text-emerald-600">
                      <CheckCircle2 className="h-5 w-5" /> Orçamento aprovado
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 font-medium text-destructive">
                      <XCircle className="h-5 w-5" /> Orçamento recusado
                    </p>
                  )}
                  {summary.responded_at && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Respondido em{' '}
                      {new Date(summary.responded_at).toLocaleString('pt-BR')}
                    </p>
                  )}
                  {summary.response_notes && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                      Observação: {summary.response_notes}
                    </p>
                  )}
                </div>
              ) : expirado ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
                  Este link expirou. Fale com seu vendedor para receber um novo link de aprovação.
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="approval-notes">Observação (opcional)</Label>
                    <Textarea
                      id="approval-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex.: aprovado com prazo de entrega até o dia 20."
                      rows={3}
                    />
                  </div>
                  {responseError && (
                    <p className="text-sm text-destructive">{describeApprovalError(responseError)}</p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Button
                      onClick={() => handleRespond('approved')}
                      disabled={isResponding}
                      className="bg-emerald-600 hover:bg-emerald-700"
                    >
                      {isResponding ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                      )}
                      Aprovar orçamento
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleRespond('rejected')}
                      disabled={isResponding}
                      className="border-destructive/40 text-destructive hover:bg-destructive/5"
                    >
                      <XCircle className="mr-2 h-4 w-4" /> Recusar
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Dúvidas? Fale com seu vendedor Promo Brindes.
        </p>
      </div>
    </div>
  );
}