/**
 * Botão exibido quando o desconto do orçamento passa da alçada máxima do vendedor
 * (`seller_discount_limits.approval_required_above`), faixa em que nem a aprovação
 * do gestor libera a proposta. Extraído de QuoteBuilderSummaryColumn para manter
 * o arquivo principal abaixo do limite de tamanho do repositório.
 */
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface QuoteDiscountOverApprovalButtonProps {
  maxApprovalPercent?: number | null;
  disabled?: boolean;
}

export function QuoteDiscountOverApprovalButton({
  maxApprovalPercent,
  disabled,
}: QuoteDiscountOverApprovalButtonProps) {
  return (
    <Button
      size="lg"
      data-testid="quote-discount-over-approval-button"
      variant="destructive"
      className="h-12 flex-1 gap-2 text-sm font-bold"
      onClick={() =>
        toast.error('Desconto acima da alçada máxima', {
          description: `Reduza o desconto para até ${maxApprovalPercent ?? 0}%: acima disso nem a aprovação do gestor libera a proposta.`,
          duration: 8000,
        })
      }
      disabled={disabled}
    >
      <ShieldAlert className="h-5 w-5" />
      Acima da alçada máxima
    </Button>
  );
}
