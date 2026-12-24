/**
 * Badge + popover com os campos obrigatórios que faltam para enviar o orçamento.
 * Extraído de QuoteBuilderSummaryColumn para manter o arquivo abaixo do limite
 * de tamanho do repositório.
 */
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const FIELD_LABELS = [
  ['empresa', 'Empresa'],
  ['contato', 'Contato'],
  ['forma_pagamento', 'Forma de Pagamento'],
  ['prazo_pagamento', 'Prazo de Pagamento'],
  ['prazo_entrega', 'Prazo de Entrega'],
  ['frete', 'Frete'],
  ['valor_frete', 'Valor do Frete'],
  ['itens', 'Itens do Orçamento'],
] as const;

export function getMissingFieldLabels(validationErrors: string[], isFormValid: boolean): string[] {
  if (isFormValid) return [];
  return FIELD_LABELS.filter(([key]) => validationErrors.includes(key)).map(([, label]) => label);
}

interface QuoteMissingFieldsPopoverProps {
  missingLabels: string[];
}

export function QuoteMissingFieldsPopover({ missingLabels }: QuoteMissingFieldsPopoverProps) {
  if (missingLabels.length === 0) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-label={`${missingLabels.length} campo(s) obrigatório(s) pendente(s)`}
          data-testid="quote-missing-fields-trigger"
          className="relative h-12 w-12 shrink-0 border-destructive/40 bg-destructive/5 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <AlertTriangle className="h-5 w-5" />
          <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">
            {missingLabels.length}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        className="z-50 w-64 border-destructive/40 bg-popover p-3 text-popover-foreground shadow-xl backdrop-blur-none"
        data-testid="quote-missing-fields-popover"
      >
        <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-destructive">
          <AlertTriangle className="h-3.5 w-3.5" /> Campos obrigatórios pendentes
        </p>
        <ul className="list-inside list-disc space-y-0.5 text-xs text-foreground">
          {missingLabels.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
