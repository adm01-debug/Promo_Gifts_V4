import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, FileText, PackageX, RefreshCw } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOrderView } from '@/hooks/orders/useOrderView';
import { formatCurrency } from '@/lib/format';

const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  processing: 'Em processamento',
  in_production: 'Em produção',
  shipped: 'Enviado',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

const label = (value: string | null) => (value ? (ORDER_STATUS_LABEL[value] ?? value) : '-');

/** Leitura do pedido gerado a partir de um orçamento aprovado (`orders` + `order_items`). */
export default function OrderViewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: order, isLoading, isError, error, refetch } = useOrderView(id);

  const back = () => navigate('/orcamentos');

  if (isLoading) {
    return (
      <div
        className="mx-auto w-full max-w-5xl space-y-4 px-4 py-4"
        data-testid="order-view-loading"
      >
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div
        className="mx-auto w-full max-w-5xl px-4 py-12 text-center"
        data-testid="order-view-empty"
      >
        <PackageX className="mx-auto mb-4 h-16 w-16 text-muted-foreground" />
        <h2 className="font-display text-xl font-semibold">
          {isError ? 'Não foi possível carregar o pedido' : 'Pedido não encontrado'}
        </h2>
        <p className="mt-2 text-muted-foreground">
          {isError
            ? error instanceof Error
              ? error.message
              : 'Tente novamente.'
            : 'O pedido não existe ou você não tem acesso a ele.'}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {isError && (
            <Button onClick={() => refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" /> Tentar novamente
            </Button>
          )}
          <Button variant="outline" onClick={back}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para Orçamentos
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageSEO title={`Pedido ${order.order_number}`} description="Detalhes do pedido" />
      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-4 pb-24 md:pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={back} aria-label="Voltar">
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="font-display text-lg font-semibold" data-testid="order-view-title">
                Pedido {order.order_number}
              </h1>
              <p className="text-xs text-muted-foreground">
                Criado em{' '}
                {format(new Date(order.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
              </p>
            </div>
            <Badge variant="secondary">{label(order.status)}</Badge>
          </div>
          {order.quote_id && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/orcamentos/${order.quote_id}`)}
              data-testid="order-view-quote-link"
            >
              <FileText className="mr-2 h-4 w-4" /> Ver orçamento de origem
            </Button>
          )}
        </div>

        <Card>
          <CardContent className="grid gap-3 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Cliente</p>
              <p className="font-medium">{order.client_name || '-'}</p>
              {order.client_company && (
                <p className="text-muted-foreground">{order.client_company}</p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Situação de entrega</p>
              <p className="font-medium">{label(order.fulfillment_status)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pagamento</p>
              <p className="font-medium">{order.payment_terms || '-'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Prazo de entrega</p>
              <p className="font-medium">{order.delivery_time || '-'}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {order.items.length === 0 ? (
              <p
                className="p-6 text-center text-sm text-muted-foreground"
                data-testid="order-view-no-items"
              >
                Este pedido não tem itens.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="p-3 font-medium">Produto</th>
                    <th className="p-3 text-right font-medium">Qtd</th>
                    <th className="p-3 text-right font-medium">Unitário</th>
                    <th className="p-3 text-right font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id} className="border-b last:border-0">
                      <td className="p-3">
                        <span className="font-medium">{item.product_name ?? 'Produto'}</span>
                        {item.product_sku && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {item.product_sku}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right tabular-nums">{item.quantity}</td>
                      <td className="p-3 text-right tabular-nums">
                        {formatCurrency(item.unit_price)}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {formatCurrency(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="ml-auto max-w-xs space-y-1 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Itens</span>
              <span className="tabular-nums">{formatCurrency(order.computedItemsSubtotal)}</span>
            </div>
            {(order.discount_amount ?? 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Desconto</span>
                <span className="tabular-nums">- {formatCurrency(order.discount_amount ?? 0)}</span>
              </div>
            )}
            {(order.shipping_cost ?? 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Frete</span>
                <span className="tabular-nums">{formatCurrency(order.shipping_cost ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-1 font-semibold">
              <span>Total</span>
              <span className="tabular-nums" data-testid="order-view-total">
                {formatCurrency(order.total)}
              </span>
            </div>
            {!order.checkoutConsistent && (
              <p className="pt-1 text-xs text-destructive" data-testid="order-view-inconsistent">
                O total gravado não fecha com os itens (esperado{' '}
                {formatCurrency(order.expectedCheckoutTotal)}).
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
