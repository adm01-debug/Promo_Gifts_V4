/**
 * Kit Auto-Save Hook
 * Saves kit state automatically with debounce (5 seconds).
 * Only triggers after the user has made meaningful changes.
 *
 * BUG-11 FIX: usar refs para dependencias instaveis (kitState, kitQuantity,
 * onKitIdCreated) para que saveToDb nao seja recriado a cada render do pai.
 * Timer de 5s isolado de re-renders intermediarios.
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { KitState } from '@/lib/kit-builder';
import { logger } from '@/lib/logger';
import {
  buildKitPersistencePayload,
  persistCustomKitAtomically,
  type KitDraftContext,
} from '@/lib/kit-builder/persistence';
import {
  useKitUnloadBackup,
  type PendingKitOperation,
  type UnloadBackup,
} from './useKitUnloadBackup';

export type { BackupFullState } from './useKitUnloadBackup';

const AUTO_SAVE_DELAY_MS = 5000;

interface AutoSaveResult {
  lastSavedAt: Date | null;
  isSaving: boolean;
  autoSavedKitId: string | null;
  /** A visible, sanitized state — failed automatic saves must not be log-only. */
  autoSaveError: string | null;
  /** True when the last save failed with a PostgreSQL 40001 serialization conflict. */
  isConflictError: boolean;
  /** Replays the most recent snapshot with the same optimistic revision rules. */
  retryLastSave: () => Promise<void>;
  /** Cancels a debounced save before the explicit save action takes ownership. */
  cancelPendingSave: () => void;
  /** Solta o kit atual ("Novo kit"): o que vier depois grava como kit novo. */
  detach: () => void;
  /** Reenvia a criação que ficou sem resposta, em vez de criar um segundo kit. */
  resumeOperation: (operation: PendingKitOperation) => void;
  /** Supersedes any failed automatic operation after a successful explicit save. */
  acknowledgeManualSave: (kitId: string, revision: number) => void;
  /** Reads and clears the localStorage backup written on beforeunload, if any. */
  consumeUnloadBackup: () => UnloadBackup | null;
  /** Re-persists a backup to localStorage (use before cross-kit navigation to preserve fullState). */
  persistUnloadBackup: (backup: UnloadBackup) => void;
}

export function useKitAutoSave(
  kitState: KitState,
  kitQuantity: number,
  currentKitId: string | undefined,
  currentRevision: number | null,
  onKitIdCreated?: (id: string, revision: number) => void,
  enabled = true,
  context: KitDraftContext = {},
  {
    awaitingConfirmation = false,
    manualSaveInFlight = false,
  }: { awaitingConfirmation?: boolean; manualSaveInFlight?: boolean } = {},
): AutoSaveResult {
  const { user } = useAuth();
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [autoSavedKitId, setAutoSavedKitId] = useState<string | null>(currentKitId || null);
  const [autoSaveError, setAutoSaveError] = useState<string | null>(null);
  const [isConflictError, setIsConflictError] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const snapshotRef = useRef<string>('');
  const hasUnsavedChangesRef = useRef(false);
  const isFirstRender = useRef(true);
  const wasActiveRef = useRef(enabled || awaitingConfirmation);
  // Há edição ou confirmação esperando a quantidade para poder ser gravada.
  const heldRef = useRef(false);
  const manualSaveInFlightRef = useRef(manualSaveInFlight);
  const manualStartVersionRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const editVersionRef = useRef(0);
  const saveToDbRef = useRef<(() => Promise<void>) | null>(null);
  const pendingOperationRef = useRef<(PendingKitOperation & { editVersion: number }) | null>(null);

  /**
   * BUG-11 FIX: usar refs para dependencias instaveis.
   *
   * PROBLEMA ORIGINAL: `onKitIdCreated` (funcao inline do componente pai, nova referencia
   * a cada render) estava nas deps de `saveToDb` via useCallback. Isso recriava `saveToDb`
   * a cada render do pai -> o useEffect de snapshot incluia `saveToDb` nas deps -> seu cleanup
   * (`clearTimeout(timerRef.current)`) cancelava o timer de 5s antes de disparar -> o auto-save
   * nunca executava.
   *
   * SOLUCAO: todas as props instaveis lidas via refs. `saveToDb` tem deps estaveis
   * [user?.id, currentKitId] e nao precisa ser recriado a cada render.
   * O timer de 5s sobrevive a re-renders do componente pai.
   */
  const kitStateRef = useRef<KitState>(kitState);
  const kitQuantityRef = useRef<number>(kitQuantity);
  const onKitIdCreatedRef = useRef<((id: string, revision: number) => void) | undefined>(
    onKitIdCreated,
  );
  const autoSavedKitIdRef = useRef<string | null>(currentKitId || null);
  const revisionRef = useRef<number | null>(currentRevision);
  const enabledRef = useRef(enabled);
  const contextRef = useRef(context);
  // Geracao do contexto (dono + kit). Incrementa a cada troca REAL, para que uma
  // operacao em voo saiba que a resposta dela ja nao pertence a esta tela.
  const contextGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const identityRef = useRef<{ userId: string | undefined; kitId: string | null | undefined }>({
    userId: user?.id,
    kitId: currentKitId,
  });

  // Update mutable callback inputs only after React commits the render. Writing
  // refs during render can leak an abandoned concurrent render into a timer.
  useEffect(() => {
    kitStateRef.current = kitState;
    kitQuantityRef.current = kitQuantity;
    onKitIdCreatedRef.current = onKitIdCreated;
    enabledRef.current = enabled;
    contextRef.current = context;
    manualSaveInFlightRef.current = manualSaveInFlight;
  }, [onKitIdCreated, context, enabled, kitQuantity, kitState, manualSaveInFlight]);

  // saveToDb usa apenas deps estaveis -- nao recria a cada mudanca de kitState/onKitIdCreated
  const saveToDb = useCallback(async () => {
    const currentKitState = kitStateRef.current;
    const currentKitQuantity = kitQuantityRef.current;
    const currentOnKitIdCreated = onKitIdCreatedRef.current;

    if (!user?.id || !enabledRef.current || manualSaveInFlightRef.current) return;

    // A slow network must not allow overlapping autosaves with the same
    // revision. Keep at most one trailing save, which always reads the newest
    // state from refs below.
    if (saveInFlightRef.current) {
      saveQueuedRef.current = true;
      return;
    }

    // Don't auto-save empty kits
    if (!currentKitState.box && currentKitState.items.length === 0) return;

    const kitId = autoSavedKitIdRef.current || currentKitId;
    const generationAtStart = contextGenerationRef.current;
    saveInFlightRef.current = true;
    setIsSaving(true);
    try {
      const operation = pendingOperationRef.current ?? {
        requestId: globalThis.crypto.randomUUID(),
        kitId: kitId ?? undefined,
        expectedRevision: kitId ? revisionRef.current : null,
        payload: buildKitPersistencePayload(
          user.id,
          currentKitState,
          currentKitQuantity,
          contextRef.current,
        ),
        editVersion: editVersionRef.current,
      };
      // A transport failure may happen after the transaction commits. Keep both
      // the idempotency key and the exact payload frozen until the response is
      // recovered; changing updated_at would also change the server payload hash.
      pendingOperationRef.current = operation;

      const data = await persistCustomKitAtomically({
        kitId: operation.kitId,
        expectedRevision: operation.expectedRevision,
        payload: operation.payload,
        requestId: operation.requestId,
      });
      // A resposta pertence ao contexto em que a operacao COMECOU. Se o usuario saiu da
      // tela, trocou de conta ou trocou de kit enquanto ela estava em voo, adotar
      // id/revisao aqui escreveria o resultado do kit A no estado do kit B — e o
      // consumidor (useKitBuilderPageState.ts:139-142) propagaria isso para
      // setCurrentKitId/setCurrentRevision, fazendo os autosaves seguintes mirarem o kit
      // errado com a revisao errada e anulando a trava otimista.
      if (!mountedRef.current || contextGenerationRef.current !== generationAtStart) {
        // A fila, se houver, já é do kit novo: o `finally` a dispara.
        if (!mountedRef.current) saveQueuedRef.current = false;
        return;
      }
      pendingOperationRef.current = null;
      autoSavedKitIdRef.current = data.id;
      revisionRef.current = data.revision;
      setAutoSavedKitId(data.id);
      currentOnKitIdCreated?.(data.id, data.revision);
      // A retry must recover the frozen operation first. If the user edited
      // while that failed operation was pending, immediately persist a second
      // snapshot at the newly returned revision instead of reporting a false
      // "saved" state for the older payload.
      const hasNewerEdits = editVersionRef.current > operation.editVersion;
      if (hasNewerEdits) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = undefined;
        }
        saveQueuedRef.current = true;
      } else {
        hasUnsavedChangesRef.current = false;
        setLastSavedAt(new Date());
        setAutoSaveError(null);
        setIsConflictError(false);
      }
    } catch (err) {
      // Falha do kit que já saiu da tela não vira aviso no kit novo.
      if (contextGenerationRef.current !== generationAtStart) return;
      const isConflict = (err as { code?: string })?.code === '40001';
      logger.warn('[auto-save] Failed:', err);
      setIsConflictError(isConflict);
      setAutoSaveError(
        isConflict
          ? 'Outro dispositivo editou este kit ao mesmo tempo. Recarregue a página para obter a versão mais recente.'
          : 'O rascunho ainda não foi salvo. Tente novamente antes de sair.',
      );
    } finally {
      saveInFlightRef.current = false;
      if (mountedRef.current) setIsSaving(false);
      if (saveQueuedRef.current) {
        saveQueuedRef.current = false;
        queueMicrotask(() => {
          void saveToDbRef.current?.();
        });
      }
    }
  }, [user?.id, currentKitId]); // FIX: dependências mutáveis são lidas pelos refs acima

  useEffect(() => {
    saveToDbRef.current = saveToDb;
  }, [saveToDb]);

  const clearPending = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    saveQueuedRef.current = false;
  }, []);

  const scheduleSave = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = undefined;
      void saveToDbRef.current?.();
    }, AUTO_SAVE_DELAY_MS);
  }, []);

  const cancelPendingSave = useCallback(() => {
    manualStartVersionRef.current = editVersionRef.current;
    clearPending();
  }, [clearPending]);

  const invalidateContext = useCallback(() => {
    contextGenerationRef.current += 1;
    clearPending();
    pendingOperationRef.current = null;
    heldRef.current = false;
  }, [clearPending]);

  const detach = useCallback(() => {
    invalidateContext();
    autoSavedKitIdRef.current = null;
    revisionRef.current = null;
    hasUnsavedChangesRef.current = false;
    setAutoSavedKitId(null);
    setLastSavedAt(null);
    setAutoSaveError(null);
    setIsConflictError(false);
  }, [invalidateContext]);

  const resumeOperation = useCallback((operation: PendingKitOperation) => {
    pendingOperationRef.current = { ...operation, editVersion: editVersionRef.current };
  }, []);

  // Trocar de dono ou de kit invalida o trabalho pendente DESTA tela. O timer de
  // debounce guarda o closure do render que o agendou (saveToDb le user?.id do proprio
  // closure, :147) e o effect de snapshot sai cedo quando o snapshot nao mudou (:298),
  // entao sem isto o timer antigo dispara depois da troca: medido, gravava o rascunho
  // anterior com p_kit_id do kit novo e o usuario ja deslogado no payload.
  //
  // Adotar o id que o servidor devolveu para um kit novo NAO e troca de contexto —
  // cancelar ali derrubaria a edicao pendente que o handoff de created-ID preserva.
  useEffect(() => {
    const anterior = identityRef.current;
    identityRef.current = { userId: user?.id, kitId: currentKitId };
    const trocouDono = anterior.userId !== user?.id;
    const adotouProprioId = !!currentKitId && currentKitId === autoSavedKitIdRef.current;
    const trocouKit = anterior.kitId !== currentKitId && !adotouProprioId;
    if (!trocouDono && !trocouKit) return;
    invalidateContext();
  }, [user?.id, currentKitId, invalidateContext]);

  const retryLastSave = useCallback(async () => {
    setAutoSaveError(null);
    await saveToDbRef.current?.();
  }, []);

  const acknowledgeManualSave = useCallback(
    (kitId: string, revision: number) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = undefined;
      }
      pendingOperationRef.current = null;
      saveQueuedRef.current = false;
      autoSavedKitIdRef.current = kitId;
      revisionRef.current = revision;
      // O que foi editado enquanto o salvamento manual corria ainda falta gravar.
      hasUnsavedChangesRef.current = editVersionRef.current > manualStartVersionRef.current;
      if (hasUnsavedChangesRef.current) scheduleSave();
      setAutoSavedKitId(kitId);
      setLastSavedAt(new Date());
      setAutoSaveError(null);
      setIsConflictError(false);
    },
    [scheduleSave],
  );

  // Falhou o salvamento manual (ou o timer venceu durante ele): volta a agendar.
  useEffect(() => {
    if (manualSaveInFlight || !hasUnsavedChangesRef.current || timerRef.current) return;
    if (enabledRef.current && !saveInFlightRef.current) scheduleSave();
  }, [manualSaveInFlight, scheduleSave]);

  // Snapshot effect: agenda o timer quando o estado muda de forma relevante
  useEffect(() => {
    const nextSnapshot = JSON.stringify({
      box: kitState.box?.id,
      items: kitState.items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        selectedVariantId: item.selectedVariantId ?? null,
        selectedColor: item.selectedColor ?? null,
        selectedSize: item.selectedSize ?? null,
        sku: item.sku,
        price: item.price,
      })),
      personalization: kitState.personalization,
      name: kitState.name,
      kitType: kitState.kitType,
      identity: kitState.identity ?? null,
      qty: kitQuantity,
      // Só trocar de etapa não é edição: a etapa vai junto no próximo salvamento.
      context: { ...context, step: undefined },
    });

    if (isFirstRender.current) {
      isFirstRender.current = false;
      snapshotRef.current = nextSnapshot;
      return;
    }

    // Hydrating a saved kit is not a user edit. Capture it as the new
    // baseline so an old/default snapshot cannot overwrite the remote draft.
    // Quantidade por confirmar não é hidratação: as edições ficam guardadas.
    const active = enabled || awaitingConfirmation;
    if (!active || !wasActiveRef.current) {
      wasActiveRef.current = active;
      heldRef.current = awaitingConfirmation;
      snapshotRef.current = nextSnapshot;
      return;
    }

    const confirmed = enabled && heldRef.current;
    heldRef.current = awaitingConfirmation;
    if (nextSnapshot === snapshotRef.current && !confirmed) return;
    snapshotRef.current = nextSnapshot;
    editVersionRef.current += 1;
    hasUnsavedChangesRef.current = true;

    // NOTA: sem cleanup aqui -- o timer deve sobreviver a re-renders intermedios.
    // O cleanup de unmount e tratado pelo effect dedicado abaixo.
    if (awaitingConfirmation) clearPending();
    else scheduleSave();
  }, [
    kitState.box?.id,
    kitState.items,
    kitState.personalization,
    kitState.name,
    kitState.kitType,
    kitState.identity,
    kitQuantity,
    context,
    saveToDb,
    enabled,
    awaitingConfirmation,
    clearPending,
    scheduleSave,
  ]);

  // Voltou a conexão: grava o que ficou pendente sem esperar uma nova edição.
  useEffect(() => {
    const resume = () => {
      if (isConflictError || !hasUnsavedChangesRef.current || timerRef.current) return;
      saveToDbRef.current?.().catch(() => undefined);
    };
    window.addEventListener('online', resume);
    return () => window.removeEventListener('online', resume);
  }, [isConflictError]);

  // Cleanup dedicado ao unmount -- cancela qualquer timer pendente
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Update autoSavedKitId when currentKitId changes externally
  useEffect(() => {
    if (currentKitId) {
      setAutoSavedKitId(currentKitId);
      autoSavedKitIdRef.current = currentKitId;
      pendingOperationRef.current = null;
    }
  }, [currentKitId]);

  useEffect(() => {
    revisionRef.current = currentRevision;
  }, [currentRevision]);

  const { consumeUnloadBackup, persistUnloadBackup } = useKitUnloadBackup(
    user?.id,
    enabled || awaitingConfirmation,
    () => {
      // Pending and failed edits remain recoverable even after their timer has
      // elapsed. A confirmed clean snapshot must not overwrite an old backup.
      if (
        !snapshotRef.current ||
        (!hasUnsavedChangesRef.current &&
          !timerRef.current &&
          !saveInFlightRef.current &&
          !saveQueuedRef.current)
      )
        return null;
      const ks = kitStateRef.current;
      if (!autoSavedKitIdRef.current && !ks.box && ks.items.length === 0) return null;
      const pending = pendingOperationRef.current;
      return {
        kitId: autoSavedKitIdRef.current,
        snapshot: snapshotRef.current,
        savedAt: Date.now(),
        revision: revisionRef.current,
        fullState: {
          name: ks.name,
          kitType: ks.kitType,
          box: ks.box,
          items: ks.items,
          personalization: ks.personalization,
          identity: ks.identity,
          notes: ks.notes,
          qty: kitQuantityRef.current,
          quantityUnconfirmed: !enabledRef.current,
          quoteClient: contextRef.current.quoteClient ?? {},
          aiBriefing: contextRef.current.aiBriefing,
          // Só a criação corre risco de duplicar; kit existente tem a trava de revisão.
          pendingOperation: pending && !pending.kitId ? pending : undefined,
        },
      };
    },
  );

  return {
    lastSavedAt,
    isSaving,
    autoSavedKitId,
    autoSaveError,
    isConflictError,
    retryLastSave,
    cancelPendingSave,
    detach,
    resumeOperation,
    acknowledgeManualSave,
    consumeUnloadBackup,
    persistUnloadBackup,
  };
}
