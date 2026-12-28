/**
 * Quadro do item fora do catálogo. Montado só enquanto aberto: fechar descarta tudo o que foi
 * digitado, inclusive o valor do fornecedor.
 */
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
import { parseCount } from '@/lib/sourced-item/form';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { SourcedItemLookalikes } from './SourcedItemLookalikes';
import { SourcedItemResult } from './SourcedItemResult';
import {
  SourcedItemCostFields,
  SourcedItemNoteField,
  SourcedItemSupplierFields,
} from './SourcedItemSupplierFields';
import { useSourcedItemForm } from './useSourcedItemForm';

export interface SourcedItemDialogProps {
  organizationId: string;
  userId: string;
  canInformCost: boolean;
  initialName: string;
  onClose: () => void;
  onAdd: (item: QuoteItem) => void;
  onPickCatalog: (name: string) => void;
}

export function SourcedItemDialog({
  organizationId,
  userId,
  canInformCost,
  initialName,
  onClose,
  onAdd,
  onPickCatalog,
}: SourcedItemDialogProps) {
  const form = useSourcedItemForm({
    organizationId,
    userId,
    canInformCost,
    initialName,
    onAdd,
  });
  const { values, set, result, busy } = form;
  const spinner = busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        data-testid="sourced-item-dialog"
      >
        <DialogHeader>
          <DialogTitle>Item fora do catálogo</DialogTitle>
          <DialogDescription>
            {canInformCost
              ? 'Diga o que o cliente pediu e o que o fornecedor cobra. O preço é calculado pelo sistema.'
              : 'Diga o que o cliente pediu. Compras cota e o preço é calculado pelo sistema.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="sourced-name">Nome do item</Label>
            <Input
              id="sourced-name"
              value={values.name}
              maxLength={200}
              autoFocus
              onChange={(e) => set({ name: e.target.value, catalogProductId: null })}
            />
          </div>
          {!values.catalogProductId && (
            <SourcedItemLookalikes
              name={values.name}
              onUse={(item) => {
                onClose();
                onPickCatalog(item.name);
              }}
              onOtherSupplier={(item) =>
                set({ catalogProductId: item.product_id, name: item.name })
              }
            />
          )}
          <div className="space-y-1">
            <Label htmlFor="sourced-quantity">Quantidade</Label>
            <Input
              id="sourced-quantity"
              inputMode="numeric"
              className="w-32"
              value={values.quantity}
              onChange={(e) => set({ quantity: e.target.value })}
            />
          </div>
          <SourcedItemSupplierFields form={form} />
          {canInformCost && <SourcedItemCostFields form={form} />}
          <SourcedItemNoteField form={form} />
          {form.problem && (
            <p role="alert" className="text-sm text-destructive">
              {form.problem}
            </p>
          )}
          {result && (
            <SourcedItemResult
              result={result}
              quantity={parseCount(values.quantity) ?? 0}
              canInformCost={canInformCost}
            />
          )}
        </div>

        <DialogFooter className="gap-2">
          {result ? (
            <Button type="button" onClick={form.add} disabled={busy}>
              Adicionar ao orçamento
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant={canInformCost ? 'outline' : 'default'}
                onClick={form.askQuote}
                disabled={busy}
              >
                {!canInformCost && spinner}
                {canInformCost ? 'Não sei o valor: pedir cotação' : 'Pedir cotação'}
              </Button>
              {canInformCost && (
                <Button type="button" onClick={form.calculate} disabled={busy}>
                  {spinner}
                  Calcular preço
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
