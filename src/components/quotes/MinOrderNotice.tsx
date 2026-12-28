/** Aviso de pedido abaixo do mínimo. `value` = mercadoria já com desconto, sem frete. */
import { AlertTriangle } from 'lucide-react';
import { useCommercialRules } from '@/hooks/quotes/useCommercialRules';
import { cn } from '@/lib/utils';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function MinOrderNotice({ value, className }: { value: number; className?: string }) {
  const { rules, query } = useCommercialRules();
  if (!query.isSuccess || value >= rules.minOrderValue) return null;

  return (
    <div
      role="status"
      data-testid="min-order-notice"
      className={cn(
        'flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-xs',
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
      <p>
        <b>Abaixo do pedido mínimo de {brl(rules.minOrderValue)}.</b> Faltam{' '}
        {brl(rules.minOrderValue - value)} em produtos e gravação.
        {rules.minOrderMode === 'bloquear' &&
          ' Para enviar ao cliente, peça a liberação do Coordenador Comercial.'}
      </p>
    </div>
  );
}
