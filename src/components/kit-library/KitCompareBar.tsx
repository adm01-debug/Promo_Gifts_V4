/**
 * KitCompareBar — barra de seleção múltipla para comparar kits da biblioteca.
 * O diálogo de comparação (`KitComparisonDialog`) já existia pronto e sem
 * consumidor: aqui fica o gatilho que faltava.
 */
import { Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';

const MAX_KITS = 3;

/** Mantém no máximo 3 kits, descartando o mais antigo ao estourar o limite. */
export function nextCompareSelection(prev: string[], id: string): string[] {
  if (prev.includes(id)) return prev.filter((x) => x !== id);
  return prev.length >= MAX_KITS ? [...prev.slice(1), id] : [...prev, id];
}

interface Props {
  count: number;
  onClear: () => void;
  onCompare: () => void;
}

export function KitCompareBar({ count, onClear, onCompare }: Props) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3"
      data-testid="kit-compare-bar"
    >
      <div className="flex items-center gap-2 text-sm">
        <Scale className="h-4 w-4 text-muted-foreground" />
        {count === 0 ? (
          <span className="text-muted-foreground">
            Marque kits com a balança para comparar composição, preço e peso (até {MAX_KITS}).
          </span>
        ) : (
          <span>
            <strong>{count}</strong> kit{count > 1 ? 's' : ''} selecionado{count > 1 ? 's' : ''}{' '}
            para comparar.
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {count > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Limpar
          </Button>
        )}
        <Button size="sm" className="gap-2" disabled={count < 2} onClick={onCompare}>
          Comparar
        </Button>
      </div>
    </div>
  );
}
