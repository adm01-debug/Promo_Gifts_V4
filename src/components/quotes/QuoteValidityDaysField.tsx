import { useEffect, useRef } from 'react';
import { addDays, format } from 'date-fns';
import { useCommercialRules } from '@/hooks/quotes/useCommercialRules';
import { quoteValidityOptions } from '@/lib/quotes/validity';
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
  /** Recebe os dias escolhidos e a data de validade já calculada (yyyy-MM-dd). */
  onChange: (dias: string, validUntil: string) => void;
}

/**
 * Campo "Validade | Proposta" das condições comerciais. Extraído de
 * QuoteBuilderPage sem mudança de comportamento (o arquivo passava do limite
 * de tamanho).
 */
export function QuoteValidityDaysField({ value, onChange }: QuoteValidityDaysFieldProps) {
  const max = useCommercialRules().rules.validityDays;
  const choose = (dias: number) =>
    onChange(String(dias), format(addDays(new Date(), dias), 'yyyy-MM-dd'));
  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  // O prazo da empresa pode chegar depois da tela, ou o rascunho ser antigo: corta no teto.
  const acimaDoTeto = Number(value) > max;
  useEffect(() => {
    if (acimaDoTeto) chooseRef.current(max);
  }, [acimaDoTeto, max]);

  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground" htmlFor="quote-validity-days">
        <span className="mr-1">📅</span>Validade | Proposta
      </Label>
      <Select
        value={acimaDoTeto ? String(max) : value}
        onValueChange={(val) => choose(parseInt(val, 10) || 1)}
      >
        <SelectTrigger
          id="quote-validity-days"
          className="h-8 text-xs [&>span]:flex-1 [&>span]:text-left [&>span]:leading-none"
        >
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {quoteValidityOptions(max).map((d) => (
            <SelectItem key={d} value={String(d)}>
              {d === 1 ? '1 dia' : `${d} dias`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
