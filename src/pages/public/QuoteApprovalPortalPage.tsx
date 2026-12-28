/**
 * Portal publico de orcamento (/aprovar/:token).
 *
 * Le `get_quote_public_portal` — RPC SECURITY DEFINER que devolve token,
 * cabecalho e itens do orcamento. O cliente ve valor, validade e condicoes de
 * pagamento sem ter conta; a resposta e a assinatura vao por `sign_quote_response`,
 * que falha fechado se o token ja foi usado ou expirou.
 */
import { useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useQuotePublicPortal } from '@/hooks/quotes/useQuotePublicPortal';

const brl = (value: number | null | undefined) =>
  typeof value === 'number'
    ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : '—';

const dataBR = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString('pt-BR') : '—';

export default function QuoteApprovalPortalPage() {
  const { token } = useParams<{ token: string }>();
  const { data, loading, error, notFound } = useQuotePublicPortal(token);

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" />
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold">Link indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Este orçamento expirou ou já foi respondido. Fale com quem enviou o link.
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold">Não foi possível abrir o orçamento</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        </div>
      </main>
    );
  }

  if (!data) return null;

  const { quote, items, token: meta } = data;
  const respondido = Boolean(meta.responded_at);

  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Orçamento {quote.quote_number ?? ''}
        </p>
        <h1 className="text-2xl font-semibold">{quote.client_name ?? 'Orçamento'}</h1>
        <p className="text-sm text-muted-foreground">
          Válido até {dataBR(quote.valid_until)}
        </p>
      </header>

      <section>
        <h2 className="mb-3 text-sm font-medium">Itens</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {items.map((item, indice) => (
            <li
              key={`${item.product_sku ?? item.product_name ?? 'item'}-${indice}`}
              className="flex items-start justify-between gap-4 p-3"
            >
              <div>
                <p className="text-sm font-medium">{item.product_name ?? 'Item'}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    item.product_sku,
                    item.color_name,
                    item.size_code,
                    item.quantity ? `${item.quantity} un.` : null,
                    item.has_personalization ? 'com personalização' : null,
                  ]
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

      {quote.payment_terms || quote.notes ? (
        <section className="space-y-2 text-sm">
          {quote.payment_terms ? (
            <p>
              <span className="text-muted-foreground">Pagamento: </span>
              {quote.payment_terms}
            </p>
          ) : null}
          {quote.notes ? <p className="text-muted-foreground">{quote.notes}</p> : null}
        </section>
      ) : null}

      {respondido ? (
        <p className="rounded-lg border border-border p-4 text-sm">
          Respondido em {dataBR(meta.responded_at)} —{' '}
          {meta.response === 'approved' ? 'aprovado' : 'recusado'}
          {meta.signer_name ? ` por ${meta.signer_name}` : ''}.
        </p>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          A aprovação é registrada pelo seu consultor no sistema Promo, para valer como aceite formal.
        </p>
      )}
    </main>
  );
}
