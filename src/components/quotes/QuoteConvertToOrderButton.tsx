import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, PackageCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/contexts/AuthContext';
import {
  canConvertQuote,
  useConvertQuoteToOrder,
  useQuoteOrderLink,
} from '@/hooks/quotes/useQuoteLifecycle';
import { formatCurrency } from '@/lib/format';
import { isChampionsOwnedQuoteStatus } from '@/lib/quotes/champions-ownership';
import { QuoteChampionsOwnershipNotice } from './QuoteChampionsOwnershipNotice';

interface QuoteConvertToOrderButtonProps {
  quote: {
    id?: string;
    status: string;
    seller_id?: string | null;
    total: number;
    client_name?: string | null;
    items?: unknown[];
  };
}

/**
 * Ação "Converter em pedido" do orçamento aprovado (RPC `convert_quote_to_order`).
 * Depois da conversão mostra o selo "Pedido #…" que leva à tela do pedido.
 */
export function QuoteConvertToOrderButton({ quote }: QuoteConvertToOrderButtonProps) {
  const navigate = useNavigate();
  const { user, isSupervisorOrAbove } = useAuth();
  const [open, setOpen] = useState(false);
  const convert = useConvertQuoteToOrder();
  const relevant = quote.status === 'approved' || quote.status === 'converted';
  const { data: order } = useQuoteOrderLink(quote.id, relevant);

  if (!quote.id || !relevant) return null;

  if (order) {
    return (
      <Button
        variant="secondary"
        onClick={() => navigate(`/pedidos/${order.id}`)}
        data-testid="quote-order-badge"
        className="h-6 gap-1 rounded-full px-2.5 text-[11px]"
      >
        <PackageCheck className="h-3 w-3" aria-hidden="true" />
        Pedido {order.order_number ?? ''}
      </Button>
    );
  }

  // Decisão do dono (13/12/2026): pedido é criado no Promo Champions. O botão
  // abaixo fica desligado; o selo do pedido antigo (acima) continua.
  if (isChampionsOwnedQuoteStatus('converted')) return <QuoteChampionsOwnershipNotice />;

  const sellerId = quote.seller_id ?? user?.id ?? null;
  const allowed = canConvertQuote({
    status: quote.status,
    hasOrder: false,
    userId: user?.id,
    sellerId: quote.seller_id,
    isCoordOrAbove: isSupervisorOrAbove,
  });
  if (!allowed || !sellerId) return null;

  const quoteId = quote.id;
  const itemCount = quote.items?.length ?? 0;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={convert.isPending}
        data-testid="quote-convert-to-order"
        className="h-6 gap-1.5 rounded-full border-primary/40 px-2.5 text-[11px] hover:border-primary hover:bg-primary/10"
      >
        {convert.isPending ? (
          <Loader2 className="h-3 w-3 animate-spin text-primary" />
        ) : (
          <PackageCheck className="h-3 w-3 text-primary" />
        )}
        Converter em pedido
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Converter em pedido?"
        description="O orçamento passa para 'Convertido' e um pedido é criado com os mesmos itens. Não dá para desfazer."
        confirmLabel="Converter"
        loading={convert.isPending}
        impactPreview={{
          title: 'Resumo do pedido',
          items: [
            `Cliente: ${quote.client_name || 'não informado'}`,
            `Itens: ${itemCount}`,
            `Total: ${formatCurrency(quote.total)}`,
          ],
        }}
        onConfirm={async () => {
          try {
            const result = await convert.mutateAsync({ quoteId, sellerId });
            navigate(`/pedidos/${result.id}`);
          } catch {
            /* toast de erro já emitido pelo hook */
          }
        }}
        testId="quote-convert-dialog"
      />
    </>
  );
}
