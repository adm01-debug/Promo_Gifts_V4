/** Fornecedor e orçamento dele; o valor só aparece para quem está liberado. */
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSupplierSuggestions } from '@/hooks/quotes/useSourcedItem';
import { PHOTO_ACCEPT } from '@/lib/sourced-item/api';
import { COST_UNIT_LABELS, COST_UNITS } from '@/lib/sourced-item/types';
import type { SourcedItemForm } from './useSourcedItemForm';

const INCLUDED = [
  ['engravingIncluded', 'gravação'],
  ['freightIncluded', 'frete'],
  ['ipiIncluded', 'IPI'],
] as const;

export function SourcedItemSupplierFields({ form }: { form: SourcedItemForm }) {
  const { values, set } = form;
  const suggestions = useSupplierSuggestions(values.crmSupplierId ? '' : values.supplierName);

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="sourced-supplier">Fornecedor</Label>
        <Input
          id="sourced-supplier"
          value={values.supplierName}
          maxLength={200}
          autoComplete="off"
          onChange={(e) => set({ supplierName: e.target.value, crmSupplierId: null })}
        />
        {!values.crmSupplierId && (suggestions.data?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1" aria-label="Fornecedores cadastrados">
            {suggestions.data?.map((s) => (
              <button
                key={s.id}
                type="button"
                className="rounded-full border px-2 py-0.5 text-[11px] hover:bg-accent"
                onClick={() => set({ supplierName: s.name, crmSupplierId: s.id })}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor="sourced-photo">Foto ou PDF do orçamento do fornecedor</Label>
        <Input
          id="sourced-photo"
          type="file"
          accept={PHOTO_ACCEPT}
          onChange={(e) => set({ file: e.target.files?.[0] ?? null })}
        />
      </div>
    </div>
  );
}

export function SourcedItemCostFields({ form }: { form: SourcedItemForm }) {
  const { values, set } = form;
  return (
    <fieldset className="space-y-3 rounded-lg border p-3" data-testid="sourced-item-cost">
      <legend className="px-1 text-xs font-medium">Quanto o fornecedor cobra</legend>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label htmlFor="sourced-cost">Valor (R$)</Label>
          <Input
            id="sourced-cost"
            inputMode="decimal"
            autoComplete="off"
            value={values.cost}
            onChange={(e) => set({ cost: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="sourced-unit">Unidade</Label>
          <Select
            value={values.unit}
            onValueChange={(v) => set({ unit: COST_UNITS.find((u) => u === v) ?? 'peca' })}
          >
            <SelectTrigger id="sourced-unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COST_UNITS.map((unit) => (
                <SelectItem key={unit} value={unit}>
                  {COST_UNIT_LABELS[unit]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {values.unit === 'lote' && (
        <div className="space-y-1">
          <Label htmlFor="sourced-pieces">Peças no lote</Label>
          <Input
            id="sourced-pieces"
            inputMode="numeric"
            value={values.piecesPerUnit}
            onChange={(e) => set({ piecesPerUnit: e.target.value })}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="text-muted-foreground">Já inclui:</span>
        {INCLUDED.map(([key, label]) => (
          <label key={key} className="flex items-center gap-1.5">
            <Checkbox
              checked={values[key]}
              onCheckedChange={(checked) => set({ [key]: checked === true })}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SourcedItemNoteField({ form }: { form: SourcedItemForm }) {
  return (
    <div className="space-y-1">
      <Label htmlFor="sourced-note">Observação para Compras (opcional)</Label>
      <Textarea
        id="sourced-note"
        rows={2}
        maxLength={1000}
        value={form.values.note}
        onChange={(e) => form.set({ note: e.target.value })}
      />
    </div>
  );
}
