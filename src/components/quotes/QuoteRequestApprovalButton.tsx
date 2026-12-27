/** Botão que abre o pedido de aprovação do orçamento. */
import { Loader2, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface QuoteRequestApprovalButtonProps {
  onClick: () => void;
  disabled: boolean;
  loading: boolean;
}

export function QuoteRequestApprovalButton({
  onClick,
  disabled,
  loading,
}: QuoteRequestApprovalButtonProps) {
  return (
    <Button
      size="lg"
      data-testid="quote-request-approval-button"
      className="h-12 flex-1 gap-2 bg-amber-500 text-sm font-bold text-white shadow-lg shadow-amber-500/20 hover:bg-amber-600"
      onClick={onClick}
      disabled={disabled}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Shield className="h-5 w-5" />}
      Solicitar Aprovação
    </Button>
  );
}
