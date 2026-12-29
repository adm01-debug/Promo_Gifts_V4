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
import type {
  KitState,
  KitBox,
  KitItem,
  KitPersonalization,
  KitIdentity,
  KitType,
} from '@/lib/kit-builder';
import { logger } from '@/lib/logger';
import type { PendingKitOperation } from './useKitUnloadBackup';
import {
  buildKitPersistencePayload,
  persistCustomKitAtomically,
  type KitDraftContext,
} from '@/lib/kit-builder/persistence';

const AUTO_SAVE_DELAY_MS = 5000;
const LS_BACKUP_KEY_PREFIX = 'kit-builder-unload-backup';

export interface BackupFullState {
  name: string;
  kitType: KitType;
  box: KitBox | null;
  items: KitItem[];
  personalization: KitPersonalization;
  identity?: KitIdentity;
  notes?: string;
  qty: number;
  /** Reposto na recuperação: o que estava na tela não pode voltar vazio. */
  quoteClient?: KitDraftContext['quoteClient'];
  aiBriefing?: KitDraftContext['aiBriefing'];
  /** Kit ao qual o rascunho pertence, para o reenvio mirar o mesmo registro. */
  kitId?: string;
  revision?: number | null;
  pendingOperation?: PendingKitOperation | null;
}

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
  /** Supersedes any failed automatic operation after a successful explicit save. */
  acknowledgeManualSave: (
    kitId: string,
    revision: number,
    payload?: ReturnType<typeof buildKitPersistencePayload>,
    editVersionBefore?: number,
  ) => void;
  /** Reads and clears the localStorage backup written on beforeunload, if any. */
  consumeUnloadBackup: () => {
    kitId: string | null;
    snapshot: string;
    savedAt: number;
    revision?: number | null;
    fullState?: BackupFullState;
  } | null;
  /**
   * Operacao que ainda nao teve confirmacao do servidor. Recarregar a tela depois
   * de uma resposta perdida precisa reenviar exatamente o que ja saiu, com a
   * mesma chave, senao o banco ganha dois kits.
   */
  pendingOperation: () => BackupFullState['pendingOperation'] | null;
  currentEditVersion: () => number;
  /** Readapta a operacao do backup para que o proximo salvamento a reenvie. */
  restorePendingOperation: (operation: BackupFullState['pendingOperation']) => void;
  /** Re-persists a backup to localStorage (use before cross-kit navigation to preserve fullState). */
  persistUnloadBackup: (backup: {
    kitId: string | null;
    snapshot: string;
    savedAt: number;
    fullState?: BackupFullState;
  }) => void;
}

export function useKitAutoSave(
  kitState: KitState,
  kitQuantity: number,
  currentKitId: string | undefined,
  currentRevision: number | null,
  onKitIdCreated?: (id: string, revision: number) => void,
  enabled = true,
  context: KitDraftContext = {},
): AutoSaveResult {
  const { user } = useAuth();
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [autoSavedKitId, setAutoSavedKitId] = useState<string | null>(currentKitId || null);
  const [autoSaveError, setAutoSaveError] = useState<string | null>(null);
  const autoSaveErrorRef = useRef<string | null>(null);
  autoSaveErrorRef.current = autoSaveError;
  const [isConflictError, setIsConflictError] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const snapshotRef = useRef<string>('');
  const hasUnsavedChangesRef = useRef(false);
  /** Editou com a gravacao bloqueada: ao liberar, o rascunho precisa ir para o servidor. */
  const blockedEditPendingRef = useRef(false);
  const isFirstRender = useRef(true);
  // Troca de kit com gravacao em andamento ou edicao pendente: o proximo envio
  // e o da edicao que ficou de fora, entao ele nao pode ser descartado por o
  // snapshot da tela ja ter sido atualizado pelo conteudo do kit recem-aberto.
  const retomadaPendenteRef = useRef(false);
  const wasEnabledRef = useRef(enabled);
  const saveInFlightRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const editVersionRef = useRef(0);
  const saveToDbRef = useRef<(() => Promise<void>) | null>(null);
  /** Edicao represada por bloqueio de gravacao, esperando a liberacao. */
  /** Versao da edicao que ficou represada (comparar so avanca com snapshot novo). */
  const blockedEditVersionRef = useRef(-1);
  /** Como agendar o salvamento da edicao represada quando o bloqueio sair. */
  const blockedEditHandlerRef = useRef<(() => void) | null>(null);
  const pendingOperationRef = useRef<{
    requestId: string;
    kitId?: string;
    expectedRevision: number | null;
    payload: ReturnType<typeof buildKitPersistencePayload>;
    editVersion: number;
  } | null>(null);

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
  // Set to true by persistUnloadBackup immediately before cross-kit navigation
  // so the beforeunload handler won't overwrite the just-persisted backup.
  const suppressNextUnloadBackupRef = useRef(false);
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
  }, [onKitIdCreated, context, enabled, kitQuantity, kitState]);

  // saveToDb usa apenas deps estaveis -- nao recria a cada mudanca de kitState/onKitIdCreated
  const saveToDb = useCallback(async () => {
    const currentKitState = kitStateRef.current;
    const currentKitQuantity = kitQuantityRef.current;
    const currentOnKitIdCreated = onKitIdCreatedRef.current;

    if (!user?.id || !enabledRef.current) return;

    // A slow network must not allow overlapping autosaves with the same
    // revision. Keep at most one trailing save, which always reads the newest
    // state from refs below.
    if (saveInFlightRef.current) {
      saveQueuedRef.current = true;
      return;
    }

    // Don't auto-save empty kits
    if (!currentKitState.box && currentKitState.items.length === 0) return;

    // O id adotado de um envio anterior so vale para o kit que esta na tela: depois
    // de abrir outro kit ele manda o payload novo para o rascunho antigo.
    const kitId = autoSavedKitIdRef.current === (currentKitId ?? null)
      ? autoSavedKitIdRef.current
      : currentKitId;
    const generationAtStart = contextGenerationRef.current;
    // Ha conteudo de kit (a tela nao esta vazia) esperando gravar.
    retomadaPendenteRef.current = true;
    saveInFlightRef.current = true;
    setIsSaving(true);
    try {
      // A operacao congelada pertence ao kit em que ela comecou: depois de trocar
      // de kit, reenvia-la gravava a edicao do kit A no kit B.
      // Edicao pendente feita em OUTRO kit continua pendente depois da troca: a
      // troca de contexto apenas limpa o que estava congelado, nunca a edicao.
      const frozen = pendingOperationRef.current;
      const frozenIsForCurrentKit = frozen ? (frozen.kitId ?? null) === (kitId ?? null) : false;
      if (frozen && !frozenIsForCurrentKit) pendingOperationRef.current = null;
      const operation = (frozenIsForCurrentKit ? frozen : null) ?? {
        requestId: globalThis.crypto.randomUUID(),
        kitId: kitId ?? undefined,
        payload: buildKitPersistencePayload(
          user.id,
          currentKitState,
          currentKitQuantity,
          contextRef.current,
        ),
        // A revisao vale no momento REAL do envio, nao no render que criou esta
        // callback: o salvamento manual pode ter voltado entre as duas coisas.
        expectedRevision: kitId ? revisionRef.current : null,
        editVersion: editVersionRef.current,
      };
      // A transport failure may happen after the transaction commits. Keep both
      // the idempotency key and the exact payload frozen until the response is
      // recovered; changing updated_at would also change the server payload hash.
      pendingOperationRef.current = operation;

      // O salvamento manual pode ter confirmado o MESMO conteudo enquanto este
      // envio estava em voo (a retomada da troca de kit cai aqui): sem isto a
      // mesma revisao ia de novo ao servidor e a trava otimista acusava conflito.
      const ack = ackRevisionRef.current;
      if (ack && (ack.kitId ?? null) === (operation.kitId ?? null) && ack.revision >= (operation.expectedRevision ?? -1)) {
        pendingOperationRef.current = null;
        saveQueuedRef.current = false;
        return;
      }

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
        pendingOperationRef.current = null;
        // A edicao pendente (do kit anterior ou do que esta na tela) continua sem
        // gravar: o `finally` entrega pela fila, que nao passa por este ramo de novo.
        saveQueuedRef.current = true;
        return;
      }
      pendingOperationRef.current = null;
      autoSavedKitIdRef.current = data.id;
      revisionRef.current = data.revision;
      retomadaPendenteRef.current = false;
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
      const isConflict = (err as { code?: string })?.code === '40001';
      logger.warn('[auto-save] Failed:', err);
      setIsConflictError(isConflict);
      setAutoSaveError(
        isConflict
          ? 'Outro dispositivo editou este kit ao mesmo tempo. Recarregue a página para obter a versão mais recente.'
          : 'O rascunho ainda não foi salvo. Tente novamente antes de sair.',
      );
      // Falha de rede com nova edicao: tenta de novo mais tarde. Bloqueado, nao agenda.
      if (enabledRef.current) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = undefined;
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = undefined;
          void saveToDbRef.current?.();
        }, AUTO_SAVE_DELAY_MS);
      }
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

  const cancelPendingSave = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    saveQueuedRef.current = false;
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
    // Lido ANTES do cancelamento: ele zera a fila e esconderia a edicao represada.
    const edicaoPendenteNaTroca =
      hasUnsavedChangesRef.current || saveInFlightRef.current || saveQueuedRef.current;
    contextGenerationRef.current += 1;
    cancelPendingSave();
    pendingOperationRef.current = null;
    // O usuario trocou de kit com a edicao do anterior ainda sem resposta: ela
    // continua pendente e vai no proximo envio, mirando o kit em que foi feita.
    if (trocouKit && edicaoPendenteNaTroca) {
      saveQueuedRef.current = true;
      hasUnsavedChangesRef.current = true;
    }
  }, [user?.id, currentKitId, cancelPendingSave]);

  const retryLastSave = useCallback(async () => {
    setAutoSaveError(null);
    await saveToDbRef.current?.();
  }, []);

  // Voltar a rede e o mesmo que o usuario pedir "tentar de novo": o rascunho que
  // falhou vai de novo sem depender de uma nova edicao na tela.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      if (!autoSaveErrorRef.current) return;
      void retryLastSave();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [retryLastSave]);

  const acknowledgeManualSave = useCallback((
    kitId: string,
    revision: number,
    payload?: ReturnType<typeof buildKitPersistencePayload>,
    editVersionBefore?: number,
  ) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    pendingOperationRef.current = null;
    saveQueuedRef.current = false;
    autoSavedKitIdRef.current = kitId;
    revisionRef.current = revision;
    ackRevisionRef.current = { kitId, revision };
    // O salvamento manual leva o estado de quando ele saiu: edicao feita durante o
    // envio (ou antes, ainda represada) continua pendente e precisa virar a
    // proxima gravacao. A versao de edicao so avanca quando o snapshot muda (:380),
    // entao ela e a prova unica de que nada mudou no intervalo.
    const versaoBase = editVersionBefore ?? editVersionRef.current;
    const foiEditado = editVersionRef.current > versaoBase;
    hasUnsavedChangesRef.current = foiEditado || blockedEditPendingRef.current;
    setAutoSavedKitId(kitId);
    setLastSavedAt(new Date());
    setAutoSaveError(null);
    setIsConflictError(false);
    if (!hasUnsavedChangesRef.current) return;
    const operation = payload
      ? {
          requestId: crypto.randomUUID(),
          kitId,
          expectedRevision: revision,
          // O manual pode ter saido antes da edicao entrar no snapshot: o envio
          // seguinte le o estado atual da tela, nao a copia congelada.
          payload: buildKitPersistencePayload(user?.id ?? '', kitStateRef.current, kitQuantityRef.current, contextRef.current),
          editVersion: editVersionRef.current,
        }
      : null;
    const agendar = () => {
      pendingOperationRef.current = operation;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = undefined;
        void saveToDbRef.current?.();
      }, AUTO_SAVE_DELAY_MS);
    };
    // Envio ja em voo: a fila e quem entrega a edicao seguinte. Sem isto a
    // operacao so ficaria armada num timer que ninguem reagenda se a tela nao
    // mudar mais, e o rascunho ficaria velho. E a retomada impede que a troca de
    // kit logo depois cancele a fila, achando que nada ficou pendente.
    if (saveInFlightRef.current) {
      saveQueuedRef.current = true;
      retomadaPendenteRef.current = true;
      return;
    }
    if (enabledRef.current) {
      agendar();
      return;
    }
    blockedEditPendingRef.current = true;
    blockedEditVersionRef.current = Number.MAX_SAFE_INTEGER;
    blockedEditHandlerRef.current = agendar;
  }, []);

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
      context,
    });

    // A revisao devolvida pelo salvamento manual e a que vale: o envio seguinte
    // do rascunho precisa partir dela, senao o servidor recusa por conflito.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      snapshotRef.current = nextSnapshot;
      return;
    }

    // Hydrating a saved kit is not a user edit. Capture it as the new
    // baseline so an old/default snapshot cannot overwrite the remote draft.
    if (!enabled) {
      // Edicao feita com a gravacao bloqueada (rascunho com quantidade a confirmar):
      // precisa ir para o servidor assim que a gravacao liberar.
      if (nextSnapshot !== snapshotRef.current) {
        blockedEditPendingRef.current = true;
        if (blockedEditVersionRef.current === -1) {
          blockedEditVersionRef.current = editVersionRef.current;
        }
      }
      wasEnabledRef.current = false;
      return;
    }

    // Liberou a gravacao (ex.: quantidade do rascunho confirmada): o que ficou
    // represado entra agora, sem esperar nova edicao.
    if (!wasEnabledRef.current) {
      wasEnabledRef.current = true;
      if (!blockedEditPendingRef.current) {
        snapshotRef.current = nextSnapshot;
        return;
      }
      blockedEditPendingRef.current = false;
      const handler = blockedEditHandlerRef.current;
      const versaoRepresada = blockedEditVersionRef.current;
      blockedEditHandlerRef.current = null;
      blockedEditVersionRef.current = -1;
      if (handler && versaoRepresada >= editVersionRef.current) {
        wasEnabledRef.current = true;
        handler();
        return;
      }
      editVersionRef.current += 1;
      hasUnsavedChangesRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = undefined;
        void saveToDb();
      }, AUTO_SAVE_DELAY_MS);
      return;
    }

    if (nextSnapshot === snapshotRef.current) return;
    snapshotRef.current = nextSnapshot;
    // Nao zera a retomada aqui: a troca de kit atualiza o snapshot no mesmo render
    // e a resposta da gravacao anterior ainda vai voltar; quem a consome e o
    // proprio envio seguinte (ou o sucesso da gravacao).
    editVersionRef.current += 1;
    hasUnsavedChangesRef.current = true;

    // Cancela timer anterior (debounce) e reagenda
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = undefined;
      void saveToDb();
    }, AUTO_SAVE_DELAY_MS);

    // NOTA: sem cleanup aqui -- o timer deve sobreviver a re-renders intermedios.
    // O cleanup de unmount e tratado pelo effect dedicado abaixo.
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
  ]);

  // Cleanup dedicado ao unmount -- cancela qualquer timer pendente
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // beforeunload backup: persists unsaved snapshot to localStorage so it can
  // be recovered after an accidental tab close or navigation.
  useEffect(() => {
    if (!enabled) return;
    const handleBeforeUnload = () => {
      if (!snapshotRef.current || !user?.id) return;
      // Pending and failed edits remain recoverable even after their timer has
      // elapsed. A confirmed clean snapshot must not overwrite an old backup.
      if (
        !hasUnsavedChangesRef.current &&
        !timerRef.current &&
        !saveInFlightRef.current &&
        !saveQueuedRef.current
      )
        return;
      if (suppressNextUnloadBackupRef.current) {
        suppressNextUnloadBackupRef.current = false;
        return;
      }
      try {
        const key = `${LS_BACKUP_KEY_PREFIX}-${user.id}`;
        const ks = kitStateRef.current;
        const fullState: BackupFullState = {
          name: ks.name,
          kitType: ks.kitType,
          box: ks.box,
          items: ks.items,
          personalization: ks.personalization,
          identity: ks.identity,
          notes: ks.notes,
          qty: kitQuantityRef.current,
          quoteClient: contextRef.current.quoteClient,
          aiBriefing: contextRef.current.aiBriefing,
          kitId: autoSavedKitIdRef.current || currentKitId || undefined,
          revision: revisionRef.current,
          pendingOperation: pendingOperationRef.current,
        };
        localStorage.setItem(
          key,
          JSON.stringify({
            kitId: autoSavedKitIdRef.current,
            snapshot: snapshotRef.current,
            savedAt: Date.now(),
            revision: revisionRef.current,
            fullState,
          }),
        );
      } catch {
        // localStorage may be unavailable in private browsing — fail silently.
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [enabled, user?.id]);

  // Update autoSavedKitId when currentKitId changes externally.
  // Soltar o kit salvo (`resetKit` leva o id para undefined) também precisa
  // refletir aqui: sem isso o autosave do kit novo herda o id do kit antigo e
  // grava por cima dele.
  useEffect(() => {
    if (currentKitId) {
      setAutoSavedKitId(currentKitId);
      autoSavedKitIdRef.current = currentKitId;
      pendingOperationRef.current = null;
      return;
    }
    if (autoSavedKitIdRef.current === null) return;
    setAutoSavedKitId(null);
    autoSavedKitIdRef.current = null;
    pendingOperationRef.current = null;
    revisionRef.current = null;
  }, [currentKitId]);

  // O ack manual grava a revisao em revisionRef antes do estado do pai chegar;
  // enquanto o prop for o valor antigo, o prop nao manda. Depois ele domina de novo.
  const ackRevisionRef = useRef<{ kitId: string | null; revision: number } | null>(null);
  useEffect(() => {
    const ack = ackRevisionRef.current;
    if (ack && ack.kitId === currentKitId && ack.revision === currentRevision) ackRevisionRef.current = null;
    if (ack && revisionRef.current === ack.revision) return;
    revisionRef.current = currentRevision;
  }, [currentRevision, currentKitId]);

  const consumeUnloadBackup = useCallback(() => {
    if (!user?.id) return null;
    try {
      const key = `${LS_BACKUP_KEY_PREFIX}-${user.id}`;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      localStorage.removeItem(key);
      return JSON.parse(raw) as {
        kitId: string | null;
        snapshot: string;
        savedAt: number;
        revision?: number | null;
        fullState?: BackupFullState;
      };
    } catch {
      return null;
    }
  }, [user?.id]);

  const persistUnloadBackup = useCallback(
    (backup: {
      kitId: string | null;
      snapshot: string;
      savedAt: number;
      fullState?: BackupFullState;
    }) => {
      if (!user?.id) return;
      try {
        const key = `${LS_BACKUP_KEY_PREFIX}-${user.id}`;
        suppressNextUnloadBackupRef.current = true;
        localStorage.setItem(key, JSON.stringify(backup));
      } catch {
        // localStorage indisponível — falha silenciosa
      }
    },
    [user?.id],
  );

  return {
    lastSavedAt,
    isSaving,
    autoSavedKitId,
    autoSaveError,
    isConflictError,
    retryLastSave,
    cancelPendingSave,
    acknowledgeManualSave,
    consumeUnloadBackup,
    persistUnloadBackup,
    pendingOperation: () => pendingOperationRef.current,
  /** Versao das edicoes ja contabilizadas (o manual salva o que estava aqui). */
  currentEditVersion: () => editVersionRef.current,
    restorePendingOperation: (
      operation: NonNullable<BackupFullState['pendingOperation']> | null | undefined,
    ) => {
      pendingOperationRef.current = operation
        ? { ...operation, editVersion: operation.editVersion ?? editVersionRef.current }
        : null;
    },
  };
}
