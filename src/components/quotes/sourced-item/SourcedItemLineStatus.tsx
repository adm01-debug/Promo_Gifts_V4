/** Situação de uma linha cotada no construtor: selo, pedido a Compras e "Atualizar valor". */
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSourcedLine } from '@/hooks/quotes/useSourcedItem';
import { isOnRequest } from '@/lib/sourced-item/item';
import type { QuotationRequest } from '@/lib/sourced-item/types';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { SourcedItemTag } from './SourcedItemTag';

function requestText(request: QuotationRequest): string | null {
  if (request.status === 'aberta') {
    const until = request.respond_by ? new Date(request.respond_by) : null;
    return until && !Number.isNaN(until.getTime())
      ? `Cotação pedida a Compras, resposta até ${until.toLocaleDateString('pt-BR')}.`
      : 'Cotação pedida a Compras.';
  }
  if (request.status === 'respondida') return 'Compras respondeu.';
  if (request.status === 'sem_fornecedor') {
    return `Compras não achou fornecedor${request.reason ? `: ${request.reason}` : '.'}`;
  }
  return null;
}

interface Props {
  item: QuoteItem;
  onChange: (patch: Partial<QuoteItem>) => void;
}

export function SourcedItemLineStatus({ item, onChange }: Props) {
  const { busy, request, isError, update, askQuote } = useSourcedLine(item, onChange);
  const pending = isOnRequest(item);
  const canAsk =
    pending &&
    !!item.id &&
    !isError &&
    (!request || request.status === 'cancelada' || request.status === 'sem_fornecedor');
  const text = request ? requestText(request) : null;

  return (
    <div className="space-y-1" data-testid="sourced-item-line">
      <SourcedItemTag onRequest={pending} />
      {isError && (
        <p role="alert" className="text-[11px] text-muted-foreground">
          Não foi possível ler o pedido de cotação.
        </p>
      )}
      {text && <p className="text-[11px] text-muted-foreground">{text}</p>}
      {pending && !item.id && (
        <p className="text-[11px] text-muted-foreground">
          Compras recebe o pedido quando o orçamento for salvo.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {(pending || request?.status === 'respondida') && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={busy}
            onClick={update}
          >
            {busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
            Atualizar valor
          </Button>
        )}
        {canAsk && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={busy}
            onClick={askQuote}
          >
            Pedir cotação
          </Button>
        )}
      </div>
    </div>
  );
}
