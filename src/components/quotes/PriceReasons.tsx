/** Motivos do pedido de aprovação além do desconto (item à mão, gravação sem custo ou fora da tabela). */
import { priceReasonLabel } from '@/lib/quotes/priceApproval';

export function PriceReasons({ reasons }: { reasons?: string[] | null }) {
  if (!reasons?.length) return null;
  return (
    <p data-testid="approval-price-reasons" className="rounded bg-warning/10 p-2 text-sm">
      <span className="font-medium">Precisa de aprovação por:</span>{' '}
      {reasons.map(priceReasonLabel).join(', ')}
    </p>
  );
}
