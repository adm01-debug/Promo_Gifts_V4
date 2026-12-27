/** Forma de pagamento da proposta. */
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface QuotePaymentMethodFieldProps {
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}

export function QuotePaymentMethodField({
  value,
  onChange,
  invalid,
}: QuotePaymentMethodFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label
        htmlFor="payment-method-select"
        className={cn('text-xs', invalid ? 'text-destructive' : 'text-muted-foreground')}
      >
        Forma | Pagamento {invalid && <span className="ml-1">*</span>}
      </Label>
      <Select data-testid="payment-method-select-root" value={value} onValueChange={onChange}>
        <SelectTrigger
          id="payment-method-select"
          data-testid="payment-method-select"
          className={cn(
            'h-8 text-xs [&>span]:flex-1 [&>span]:text-left [&>span]:leading-none',
            invalid && 'border-destructive',
          )}
        >
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="boleto">Boleto Bancário</SelectItem>
          <SelectItem value="pix_transferencia">Transferência Bancária / Pix</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
