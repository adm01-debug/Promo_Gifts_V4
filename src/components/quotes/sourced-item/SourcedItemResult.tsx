/** O que o banco decidiu para o preenchimento atual. Nunca mostra o valor do fornecedor. */
import { AlertTriangle } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { ON_REQUEST_LABEL } from '@/lib/sourced-item/item';
import { reasonMessage } from '@/lib/sourced-item/messages';
import type { SaveResult } from '@/lib/sourced-item/types';

interface Props {
  result: SaveResult;
  quantity: number;
  canInformCost: boolean;
}

export function SourcedItemResult({ result, quantity, canInformCost }: Props) {
  const firm = result.price_status === 'firme' && typeof result.unit_price === 'number';
  const price = result.unit_price ?? 0;
  const explain = !firm || result.pede_foto || result.motivo === 'confirmado_por_compras';
  const reason = explain ? reasonMessage(result.motivo) : null;
  const range = canInformCost ? result.faixa_de_venda : null;

  return (
    <div
      className="space-y-1 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm"
      role="status"
      data-testid="sourced-item-result"
    >
      {firm ? (
        <p>
          <strong>{formatCurrency(price)}</strong> por peça · total{' '}
          <strong>{formatCurrency(price * quantity)}</strong>
        </p>
      ) : (
        <p className="font-semibold">O item entra como {ON_REQUEST_LABEL}.</p>
      )}
      {reason && <p className="text-xs text-muted-foreground">{reason}</p>}
      {range && (
        <p className="text-xs text-muted-foreground">
          Itens parecidos costumam sair entre {formatCurrency(range.de)} e{' '}
          {formatCurrency(range.ate)} por peça.
        </p>
      )}
      {result.foto_repetida && (
        <p className="flex items-start gap-1.5 text-xs text-warning">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          Esta foto já foi usada em outro item. Você pode seguir; a gestão é avisada ao finalizar.
        </p>
      )}
    </div>
  );
}
