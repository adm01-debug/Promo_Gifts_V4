/** Faixa do orçamento parado à espera da aprovação de desconto. */
import { Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface Props {
  request: { requested_discount_percent: number; max_allowed_percent: number } | null | undefined;
}

export function QuoteDiscountPendingBanner({ request }: Props) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/[0.06] px-4 py-3 print:hidden">
      <div className="shrink-0 rounded-lg bg-amber-500/15 p-2">
        <Shield className="h-5 w-5 text-amber-500" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold text-amber-600">
          Aguardando aprovação de desconto
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {request
            ? `Desconto de ${request.requested_discount_percent}% solicitado (limite: ${request.max_allowed_percent}%). Aguardando decisão do administrador.`
            : 'Este orçamento está aguardando a aprovação do administrador para o desconto aplicado.'}
        </p>
      </div>
      <Badge
        variant="secondary"
        className="shrink-0 gap-1 border-amber-500/30 bg-amber-500/15 text-amber-600"
      >
        <Shield className="h-3 w-3" /> Pendente
      </Badge>
    </div>
  );
}
