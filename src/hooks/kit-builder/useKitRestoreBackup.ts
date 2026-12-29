/** Devolve ao montador a cópia local gravada ao fechar a aba. */
import { useCallback, type MutableRefObject } from 'react';
import type { BackupFullState, PendingKitOperation } from './useKitUnloadBackup';
import type { KitSnapshot } from './useKitUndoRedo';
import type { KitAISuggestionBrief, KitBuilderFlow } from '@/lib/kit-builder';
import type { KitQuoteClient } from '@/pages/kit-builder/useKitBuilderQuote';

interface RestoreBackupDeps {
  restoreKitSnapshot: (snapshot: KitSnapshot) => void;
  setKitQuantity: (quantity: number) => void;
  setQuoteClient: (client: KitQuoteClient) => void;
  setAIBriefing: (briefing: KitAISuggestionBrief) => void;
  resumeOperation: (operation: PendingKitOperation) => void;
  restoredRef: MutableRefObject<boolean>;
  flow: KitBuilderFlow;
  aiBriefing: KitAISuggestionBrief | undefined;
}

export function useKitRestoreBackup({
  restoreKitSnapshot,
  setKitQuantity,
  setQuoteClient,
  setAIBriefing,
  resumeOperation,
  restoredRef,
  flow,
  aiBriefing,
}: RestoreBackupDeps) {
  return useCallback(
    // `flowOverride`: quem acabou de chamar startFlow() no mesmo tick passa o fluxo novo,
    // porque o `flow` desta closure ainda é o anterior (evita flow 'box-first' + passo 'items').
    (fullState: BackupFullState, flowOverride?: KitBuilderFlow) => {
      restoreKitSnapshot({
        name: fullState.name,
        kitType: fullState.kitType,
        box: fullState.box,
        items: fullState.items,
        personalization: fullState.personalization,
        kitQuantity: fullState.qty,
        identity: fullState.identity ?? undefined,
        notes: fullState.notes,
        flow: flowOverride ?? flow,
        aiBriefing: fullState.aiBriefing ?? aiBriefing,
      });
      // Cópia feita com a quantidade por confirmar não confirma por conta própria.
      if (!fullState.quantityUnconfirmed) setKitQuantity(fullState.qty);
      // O cliente é o da cópia, nunca o que estava na tela antes de recuperar.
      if (fullState.quoteClient) setQuoteClient(fullState.quoteClient);
      if (fullState.aiBriefing) setAIBriefing(fullState.aiBriefing);
      if (fullState.pendingOperation) resumeOperation(fullState.pendingOperation);
      restoredRef.current = true;
    },
    [
      restoreKitSnapshot,
      setKitQuantity,
      setQuoteClient,
      setAIBriefing,
      resumeOperation,
      restoredRef,
      flow,
      aiBriefing,
    ],
  );
}
