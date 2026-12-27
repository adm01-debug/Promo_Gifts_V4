import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { checkKitItemReplacement, describeItemSwapLoss } from '@/lib/kit-builder/replace-item';
import type { CompatibilityResult, KitItem, KitState } from '@/lib/kit-builder/types';

/**
 * Trocar por um produto que não aceita gravação apaga a configuração da linha:
 * a confirmação evita que o vendedor descubra isso no orçamento.
 */
export function useKitItemSwapConfirm(
  kitState: KitState,
  onReplace: (oldItemId: string, newItem: KitItem) => CompatibilityResult,
) {
  const [swap, setSwap] = useState<{ lost: string[]; newItem: KitItem; oldItemId: string } | null>(
    null,
  );

  const handleReplaceItem = (oldItemId: string, newItem: KitItem): CompatibilityResult => {
    const lost = describeItemSwapLoss(kitState.personalization, oldItemId, newItem);
    // Troca que não cabe é recusada por quem substitui: não há o que confirmar.
    if (!lost || !checkKitItemReplacement(kitState.items, kitState.box, oldItemId, newItem).fits) {
      return onReplace(oldItemId, newItem);
    }
    setSwap({ lost, newItem, oldItemId });
    return { fits: true };
  };

  const confirmDialog = (
    <ConfirmDialog
      open={!!swap}
      onOpenChange={(open) => {
        if (!open) setSwap(null);
      }}
      title="Trocar o item e perder a gravação?"
      description="O produto escolhido não aceita gravação. A configuração abaixo será descartada."
      confirmLabel="Trocar e descartar"
      cancelLabel="Manter item atual"
      variant="warning"
      impactPreview={{ title: 'O que será descartado', items: swap?.lost ?? [] }}
      onConfirm={() => {
        const pending = swap;
        setSwap(null);
        if (pending) onReplace(pending.oldItemId, pending.newItem);
      }}
      testId="kit-item-swap-confirm"
    />
  );

  return { handleReplaceItem, confirmDialog };
}
