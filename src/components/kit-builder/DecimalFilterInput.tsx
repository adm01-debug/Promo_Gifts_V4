/** Campo numérico de filtro: aceita vírgula e mostra o erro no próprio campo. */
import { useEffect, useId, useState } from 'react';
import { Input } from '@/components/ui/input';

/** "12,5" ou "12.5" → 12.5. Vazio e zero → sem filtro; texto ilegível → null. */
export function parseFilterNumber(raw: string): number | null | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  if (!/^\d+(?:[.,]\d*)?$/.test(value)) return null;
  const parsed = Number(value.replace(',', '.'));
  return parsed > 0 ? parsed : undefined;
}

const toDraft = (value: number | undefined) =>
  value === undefined ? '' : String(value).replace('.', ',');

interface DecimalFilterInputProps {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  placeholder: string;
  /** Faixa com mínimo maior que o máximo: aponta para a explicação. */
  rangeErrorId?: string;
}

export function DecimalFilterInput({
  label,
  value,
  onChange,
  placeholder,
  rangeErrorId,
}: DecimalFilterInputProps) {
  const errorId = useId();
  const [draft, setDraft] = useState(() => toDraft(value));
  const invalid = parseFilterNumber(draft) === null;

  // Filtro limpo ou aplicado por fora (limpar, IA, kit salvo): o campo acompanha.
  useEffect(() => {
    setDraft((current) => {
      const typed = parseFilterNumber(current);
      return typed === null || typed === value ? current : toDraft(value);
    });
  }, [value]);

  return (
    <div className="space-y-1">
      <Input
        aria-label={label}
        type="text"
        inputMode="decimal"
        value={draft}
        placeholder={placeholder}
        aria-invalid={invalid || !!rangeErrorId}
        aria-describedby={invalid ? errorId : rangeErrorId}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(parseFilterNumber(event.target.value) ?? undefined);
        }}
      />
      {invalid && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          Use só números, com vírgula se precisar.
        </p>
      )}
    </div>
  );
}
