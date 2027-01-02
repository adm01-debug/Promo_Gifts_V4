import { addDays, format } from 'date-fns';
import { DEFAULT_QUOTE_VALIDITY_DAYS } from '@/lib/quotes/validity';
import { validityOptions } from '@/hooks/quotes/useQuoteBuilderState.validity';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface QuoteValidityDaysFieldProps {
  value: string;
  /** Prazo vigente em `quote_commercial_rules`. */
  maxDays?: number;
  /** Recebe os dias escolhidos e a data de validade já calculada (yyyy-MM-dd). */
  onChange: (dias: string, validUntil: string) => void;
}

/**
 * Campo "Validade | Proposta" das condições comerciais. Extraído de
 * QuoteBuilderPage sem mudança de comportamento (o arquivo passava do limite
 * de tamanho).
 */
export function QuoteValidityDaysField({
  value,
  maxDays = DEFAULT_QUOTE_VALIDITY_DAYS,
  onChange,
}: QuoteValidityDaysFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground" htmlFor="quote-validity-days">
        <span className="mr-1">📅</span>Validade | Proposta
      </Label>
      <Select
        // rascunho antigo pode trazer prazo maior; a data já vem cortada no teto
        value={Number(value) > maxDays ? String(maxDays) : value}
        onValueChange={(val) =>
          onChange(val, format(addDays(new Date(), parseInt(val, 10) || 1), 'yyyy-MM-dd'))
        }
      >
        <SelectTrigger
          id="quote-validity-days"
          className="h-8 text-xs [&>span]:flex-1 [&>span]:text-left [&>span]:leading-none"
        >
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {validityOptions(maxDays).map((d) => (
            <SelectItem key={d} value={String(d)}>
              {d === 1 ? '1 dia' : `${d} dias`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
