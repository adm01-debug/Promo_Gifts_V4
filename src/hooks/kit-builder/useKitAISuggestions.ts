/** Aplicar e somar sugestões da IA no kit. Separado do hook da página. */
import { useCallback } from 'react';
import { toast } from 'sonner';
import type { KitAIComposition, KitAISuggestionBrief } from '@/lib/kit-builder';
import type { useKitBuilder } from '@/hooks/kit-builder';

interface KitAISuggestionsParams {
  applyAIComposition: ReturnType<typeof useKitBuilder>['applyAIComposition'];
  appendAIComposition: ReturnType<typeof useKitBuilder>['appendAIComposition'];
  setAIBriefing: (briefing: KitAISuggestionBrief) => void;
  onQuantityConfirmed: () => void;
}

export function useKitAISuggestions({
  applyAIComposition,
  appendAIComposition,
  setAIBriefing,
  onQuantityConfirmed,
}: KitAISuggestionsParams) {
  const applyAISuggestion = useCallback(
    (
      suggestion: KitAISuggestionBrief,
      composition: KitAIComposition,
      requestedQuantity?: number,
    ) => {
      applyAIComposition(composition, requestedQuantity);
      if (
        typeof requestedQuantity === 'number' &&
        Number.isSafeInteger(requestedQuantity) &&
        requestedQuantity > 0
      ) {
        onQuantityConfirmed();
      }
      setAIBriefing(suggestion);
      toast.success('Composição da IA aplicada', {
        description: 'Confira variantes, estoque, personalização e valores antes de continuar.',
      });
    },
    [applyAIComposition, onQuantityConfirmed, setAIBriefing],
  );

  const appendAISuggestion = useCallback(
    (suggestion: KitAISuggestionBrief, composition: KitAIComposition) => {
      const merged = appendAIComposition(composition);
      setAIBriefing(suggestion);

      const added = merged.applied.length;
      const skipped = merged.skipped.length;

      if (added === 0) {
        toast.warning('Nenhum item da sugestão coube no kit atual', {
          description: skipped
            ? `${skipped} ${skipped === 1 ? 'item foi descartado' : 'itens foram descartados'} por falta de espaço. Ajuste a caixa ou remova itens.`
            : 'A sugestão veio vazia.',
        });
        return merged;
      }

      toast.success(
        `${added} ${added === 1 ? 'item adicionado' : 'itens adicionados'} ao kit atual`,
        {
          description: skipped
            ? `${skipped} ${skipped === 1 ? 'item não coube' : 'itens não couberam'} e ${skipped === 1 ? 'ficou' : 'ficaram'} de fora. Confira estoque e valores.`
            : 'Confira estoque, personalização e valores antes de continuar.',
        },
      );
      return merged;
    },
    [appendAIComposition, setAIBriefing],
  );

  return { applyAISuggestion, appendAISuggestion };
}
