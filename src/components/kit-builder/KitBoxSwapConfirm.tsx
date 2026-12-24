import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  boxSwapImpactItems,
  describeBoxSwapLoss,
  type BoxSwapLoss,
} from '@/lib/kit-builder/box-swap';
import type { KitBox, KitState } from '@/lib/kit-builder/types';

/**
 * L355: trocar a embalagem apaga a técnica/área/preço cotados para a anterior.
 * A confirmação existe para o vendedor não descobrir isso depois de cotar.
 * Vive fora de KitBuilderPage para a página ficar abaixo do limite de 500 linhas.
 */
export function useKitBoxSwapConfirm(kitState: KitState, onSelectBox: (box: KitBox) => void) {
  const [swap, setSwap] = useState<{ box: KitBox; loss: BoxSwapLoss } | null>(null);

  const handleSelectBox = (box: KitBox) => {
    const loss = describeBoxSwapLoss(kitState.box, box.id, kitState.personalization.box);
    if (!loss) {
      onSelectBox(box);
      return;
    }
    setSwap({ box, loss });
  };

  const confirmDialog = (
    <ConfirmDialog
      open={!!swap}
      onOpenChange={(open) => {
        if (!open) setSwap(null);
      }}
      title="Trocar a embalagem e refazer a gravação?"
      description="A gravação foi cotada para a embalagem atual. Ao trocar, a configuração abaixo deixa de valer para o novo item."
      confirmLabel="Trocar e refazer"
      cancelLabel="Manter atual"
      variant="warning"
      impactPreview={{
        title: 'O que será descartado',
        items: swap ? boxSwapImpactItems(swap.loss) : [],
      }}
      onConfirm={() => {
        const next = swap?.box;
        setSwap(null);
        if (next) onSelectBox(next);
      }}
      testId="kit-box-swap-confirm"
    />
  );

  return { handleSelectBox, confirmDialog };
}