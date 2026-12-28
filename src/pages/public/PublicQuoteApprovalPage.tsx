/**
 * Portal de aprovacao sem login (/aprovacao/:token).
 *
 * Tres passos do contrato do banco: ler a proposta (`get_quote_public_by_token`),
 * assinar (`sign_quote_public`, imutavel apos o primeiro registro) e responder
 * (`submit_quote_response`). Token morto cai em tela de link invalido; proposta
 * ja respondida abre em somente leitura.
 */
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import {
  useMarkQuoteViewed,
  usePublicQuote,
  useRespondPublicQuote,
  useSignPublicQuote,
} from '@/hooks/quotes/usePublicQuoteApproval';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const brl = (value: number | null | undefined) =>
  typeof value === 'number'
    ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : '—';

const dataBR = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString('pt-BR') : '—';

export default function PublicQuoteApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading } = usePublicQuote(token);
  useMarkQuoteViewed(token, Boolean(data));

  const assinar = useSignPublicQuote(token ?? '');
  const responder = useRespondPublicQuote(token ?? '');

  const [nome, setNome] = useState('');
  const [documento, setDocumento] = useState('');
  const [observacao, setObservacao] = useState('');
  const [assinado, setAssinado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (isLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" />
      </main>
    );
  }

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold">Link indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Esta proposta expirou ou foi despublicada. Peça um link novo para quem enviou.
          </p>
        </div>
      </main>
    );
  }

  const { quote, token: meta } = data;
  const somenteLeitura = meta.status !== 'active';
  const jaAssinou = Boolean(meta.signed_at) || assinado;

  const assinarAgora = async () => {
    setErro(null);
    try {
      const ok = await assinar.mutateAsync({ name: nome.trim(), document: documento.trim() });
      if (!ok) {
        setErro('Não foi possível registrar a assinatura. O link pode ter expirado.');
        return;
      }
      setAssinado(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao assinar a proposta.');
    }
  };

  const responderAgora = async (response: 'approved' | 'rejected') => {
    setErro(null);
    try {
      const ok = await responder.mutateAsync({
        response,
        notes: observacao.trim() || undefined,
      });
      if (!ok) {
        setErro('Não foi possível registrar a resposta. O link pode ter expirado.');
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao responder a proposta.');
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Proposta {quote.quote_number}
        </p>
        <h1 className="text-2xl font-semibold">{quote.client_name}</h1>
        <p className="text-sm text-muted-foreground">Válida até {dataBR(quote.valid_until)}</p>
      </header>

      <section>
        <h2 className="mb-3 text-sm font-medium">Itens</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {quote.items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-4 p-3">
              <div>
                <p className="text-sm font-medium">{item.product_name}</p>
                <p className="text-xs text-muted-foreground">
                  {[item.product_sku, `${item.quantity} un.`, item.has_personalization ? 'com personalização' : null]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <span className="shrink-0 text-sm">{brl(item.subtotal)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-1 rounded-lg border border-border p-4 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span>{brl(quote.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Desconto</span>
          <span>{brl(quote.discount_amount)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Frete</span>
          <span>{brl(quote.shipping_cost)}</span>
        </div>
        <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-semibold">
          <span>Total</span>
          <span>{brl(quote.total)}</span>
        </div>
      </section>

      {quote.payment_terms || quote.delivery_terms || quote.notes ? (
        <section className="space-y-2 text-sm">
          {quote.payment_terms ? (
            <p>
              <span className="text-muted-foreground">Pagamento: </span>
              {quote.payment_terms}
            </p>
          ) : null}
          {quote.delivery_terms ? (
            <p>
              <span className="text-muted-foreground">Entrega: </span>
              {quote.delivery_terms}
            </p>
          ) : null}
          {quote.notes ? <p className="text-muted-foreground">{quote.notes}</p> : null}
        </section>
      ) : null}

      {somenteLeitura ? (
        <p className="rounded-lg border border-border p-4 text-sm">
          {meta.response === 'approved' ? 'Proposta aprovada' : 'Proposta recusada'}
          {meta.responded_at ? ` em ${dataBR(meta.responded_at)}` : ''}
          {meta.signer_name ? ` por ${meta.signer_name}` : ''}.
        </p>
      ) : (
        <section className="space-y-4 rounded-lg border border-border p-4">
          <h2 className="text-sm font-medium">
            {jaAssinou ? 'Assinatura registrada' : 'Assine para responder'}
          </h2>

          {jaAssinou ? (
            <p className="text-sm text-muted-foreground">
              Assinado{meta.signer_name ? ` por ${meta.signer_name}` : ''}
              {meta.signed_at ? ` em ${dataBR(meta.signed_at)}` : ''}. Escolha abaixo.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="assinante-nome">Nome completo</Label>
                <Input
                  id="assinante-nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="assinante-doc">CPF ou CNPJ</Label>
                <Input
                  id="assinante-doc"
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value)}
                  inputMode="numeric"
                />
              </div>
            </div>
          )}

          {jaAssinou ? (
            <>
              <div className="space-y-1">
                <Label htmlFor="assinante-obs">Observação (opcional)</Label>
                <Textarea
                  id="assinante-obs"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => void responderAgora('approved')}
                  disabled={responder.isPending}
                >
                  Aprovar proposta
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void responderAgora('rejected')}
                  disabled={responder.isPending}
                >
                  Recusar proposta
                </Button>
              </div>
            </>
          ) : (
            <Button
              onClick={() => void assinarAgora()}
              disabled={assinar.isPending || nome.trim().length < 3 || documento.trim().length < 11}
            >
              Assinar proposta
            </Button>
          )}

          {erro ? (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          ) : null}
        </section>
      )}
    </main>
  );
}
