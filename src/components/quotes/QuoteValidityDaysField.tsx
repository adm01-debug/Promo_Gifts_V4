import { useEffect, useRef } from 'react';
import { addDays, format } from 'date-fns';
import { MAX_QUOTE_VALIDITY_DAYS } from '@/lib/quotes/validity';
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
        // rascunho antigo pode trazer 15 ou 30 dias; a data já vem cortada em 7
        value={Number(value) > MAX_QUOTE_VALIDITY_DAYS ? String(MAX_QUOTE_VALIDITY_DAYS) : value}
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
          <SelectItem value="1">1 dia</SelectItem>
          <SelectItem value="3">3 dias</SelectItem>
          <SelectItem value="7">7 dias</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
