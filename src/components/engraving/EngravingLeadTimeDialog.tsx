/** Prazo de uma técnica: um valor para tudo ou um por faixa de quantidade. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { LeadTimeChange } from '@/hooks/gravacao/useEngravingLeadTimes';
import { parseLeadTimeInput, type LeadTimeRange } from '@/lib/lead-time/tableLeadTimes';

interface EngravingLeadTimeDialogProps {
  tableName: string;
  ranges: readonly LeadTimeRange[];
  saving: boolean;
  onSave: (changes: LeadTimeChange[]) => void;
  onClose: () => void;
}

const rangeLabel = (range: LeadTimeRange) =>
  range.maxQuantity === null
    ? `A partir de ${range.minQuantity} un.`
    : `${range.minQuantity} a ${range.maxQuantity} un.`;

const initialText = (range: LeadTimeRange) =>
  range.mixed || range.days === null ? '' : String(range.days);

export function EngravingLeadTimeDialog({
  tableName,
  ranges,
  saving,
  onSave,
  onClose,
}: EngravingLeadTimeDialogProps) {
  const [values, setValues] = useState(() => ranges.map(initialText));
  const [all, setAll] = useState('');
  const [error, setError] = useState<string | null>(null);

  const applyToAll = () => setValues(ranges.map(() => all));

  const submit = () => {
    const changes: LeadTimeChange[] = [];
    for (const [index, range] of ranges.entries()) {
      const text = values[index] ?? '';
      // Campo intocado não grava: preserva prazos diferentes por tamanho.
      if (text === initialText(range)) continue;
      const days = parseLeadTimeInput(text);
      if (days === undefined) {
        setError('Use dias úteis inteiros, de 1 a 365, ou deixe vazio para "sem prazo".');
        return;
      }
      changes.push({ ids: range.ids, days });
    }
    if (changes.length === 0) {
      onClose();
      return;
    }
    setError(null);
    onSave(changes);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Prazo de gravação</DialogTitle>
          <DialogDescription>{tableName}. Dias úteis por faixa de quantidade.</DialogDescription>
        </DialogHeader>
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="lead-all">Mesmo prazo para todas as quantidades</Label>
            <Input
              id="lead-all"
              type="number"
              min={1}
              value={all}
              onChange={(e) => setAll(e.target.value)}
            />
          </div>
          <Button type="button" variant="outline" disabled={!all.trim()} onClick={applyToAll}>
            Preencher
          </Button>
        </div>
        <div className="space-y-2">
          {ranges.map((range, index) => (
            <div key={range.ids[0]} className="flex items-center justify-between gap-3">
              <Label htmlFor={`lead-${index}`} className="text-sm">
                {rangeLabel(range)}
              </Label>
              <Input
                id={`lead-${index}`}
                type="number"
                min={1}
                className="w-40"
                placeholder={range.mixed ? 'varia por tamanho' : 'sem prazo'}
                value={values[index] ?? ''}
                onChange={(e) =>
                  setValues((prev) => prev.map((v, i) => (i === index ? e.target.value : v)))
                }
              />
            </div>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar prazo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
