import { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
import { buildKitPersistencePayload } from '@/lib/kit-builder/persistence';
export { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import type { CustomKitRow } from '@/hooks/kit-builder/useCustomKitPersistence';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  useCustomKitPersistence,
  useCustomKitsRealtime,
  useDuplicateKitDetector,
  useKitAutoSave,
  useKitBuilder,
  useKitUndoRedo,
  useTemplateSnapshot,
  type BackupFullState,
} from '@/hooks/kit-builder';
import { useKitBuilderQuote, type KitQuoteClient } from '@/pages/kit-builder/useKitBuilderQuote';
import {
  calculateTotalKitPrice,
  type KitAISuggestionBrief,
  type KitAIComposition,
} from '@/lib/kit-builder';
import type { KitOrigin } from '@/lib/kit-builder/types';
import { useKitCatalogPriceRefresh } from '@/hooks/kit-builder/useKitCatalogPriceRefresh';
import { useKitOpenRevalidation } from '@/hooks/kit-builder/useKitOpenRevalidation';
import { logger } from '@/lib/logger';
import { useKitProductParam, useKitValidConfetti } from '@/hooks/kit-builder/useKitPageSideEffects';
import { useKitTemplateMode } from '@/hooks/kit-builder/useKitTemplateMode';
import { OCCASIONS, type Occasion } from '@/components/kit-builder/KitOccasionSelector';

export function isKitMakerLandingRoute(
  kitIdParam: string | null,
  productIdParam: string | null,
): boolean {
  return !kitIdParam && !productIdParam;
}

export function useKitBuilderPageState() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const kitIdParam = searchParams.get('kit');
  const productIdParam = searchParams.get('product');
  const originParam = searchParams.get('origin');
  const templateParam = searchParams.get('template');
  const initialFlow =
    searchParams.get('flow') === 'items' || productIdParam ? 'items-first' : 'box-first';

  const [currentKitId, setCurrentKitId] = useState<string | undefined>(kitIdParam || undefined);
  // Respostas em voo (salvamento manual/autosave) que chegaram depois de
  // `resetKit()`: sem esta trava, o resultado do kit antigo religa o kit novo
  // no id antigo — e o autosave seguinte grava por cima do kit que o cliente abriu.
  const newKitGenerationRef = useRef(0);
  /** Geração a que pertence a requisição em voo, fixada em cada disparo. */
  const adoptedGenerationRef = useRef(0);
  const [currentRevision, setCurrentRevision] = useState<number | null>(null);
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [quoteClient, setQuoteClient] = useState<KitQuoteClient>({});
  const [aiBriefing, setAIBriefing] = useState<KitAISuggestionBrief | undefined>();
  const [isLanding, setIsLanding] = useState(isKitMakerLandingRoute(kitIdParam, productIdParam));
  const [quantityNeedsConfirmation, setQuantityNeedsConfirmation] = useState(false);
  const [hydrationError, setHydrationError] = useState<string | null>(null);
  const [hydratedScope, setHydratedScope] = useState<string | null>(null);
  const [isHydrating, setIsHydrating] = useState(Boolean(kitIdParam));
  const hydratedKitIdRef = useRef<string | null>(null);

  useEffect(() => {
    setIsLanding(isKitMakerLandingRoute(kitIdParam, productIdParam));
  }, [kitIdParam, productIdParam]);

  const {
    kitState,
    wizardState,
    kitQuantity,
    availableBoxes,
    availableItems,
    allAvailableBoxes,
    allAvailableItems,
    isLoadingBoxes,
    isLoadingItems,
    boxError,
    itemError,
    refetchBoxes,
    refetchItems,
    boxFilters,
    itemFilters,
    setBoxFilters,
    setItemFilters,
    setKitName,
    selectBox,
    clearBox,
    addItem,
    replaceItem,
    appendAIComposition,
    removeItem,
    clearItems,
    updateItemQuantity,
    updateItemVariant,
    reorderItems,
    setItemPersonalization,
    setBoxPersonalization,
    setKitQuantity: updateKitQuantity,
    setIdentity,
    setNotes,
    goToStep,
    nextStep,
    prevStep,
    resetKit,
    restoreKitSnapshot,
    applyAIComposition,
    setKitType,
    setKitOrigin,
    loadKit,
    startNewFlow,
  } = useKitBuilder({ initialFlow });

  const setKitQuantity = useCallback(
    (quantity: Parameters<typeof updateKitQuantity>[0]) => {
      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        toast.error('Informe uma quantidade inteira maior que zero.');
        return;
      }
      updateKitQuantity(quantity);
      setQuantityNeedsConfirmation(false);
    },
    [updateKitQuantity],
  );

  const { isSaving, saveKit, savedKits, isLoadingKits } = useCustomKitPersistence();
  useCustomKitsRealtime();
  useTemplateSnapshot();
  const { handleAddToQuote: createQuote, isCreatingQuote } = useKitBuilderQuote();
  const {
    currentEditVersion,
    lastSavedAt,
    isSaving: isAutoSaving,
    autoSavedKitId,
    autoSaveError,
    isConflictError,
    retryLastSave,
    cancelPendingSave,
    acknowledgeManualSave,
    consumeUnloadBackup,
    persistUnloadBackup,
    restorePendingOperation,
  } = useKitAutoSave(
    kitState,
    kitQuantity,
    currentKitId,
    currentRevision,
    (id, revision) => {
      if (adoptedGenerationRef.current !== newKitGenerationRef.current) return;
      // Primeira gravação de um kit novo: o histórico da tela anterior não vale mais.
      if (!currentKitId) resetHistory();
      setCurrentKitId(id);
      setCurrentRevision(revision);
    },
    !isHydrating &&
      !hydrationError &&
      !quantityNeedsConfirmation &&
      (!kitIdParam || hydratedScope === `${user?.id ?? 'anonymous'}:${kitIdParam}`),
    { quoteClient, flow: wizardState.flow, aiBriefing },
  );
  const {
    pushSnapshot,
    reset: resetHistory,
    undo: undoSnapshot,
    redo: redoSnapshot,
    canUndo,
    canRedo,
    isRestoring,
  } = useKitUndoRedo();
  useDuplicateKitDetector();

  // `/montar-kit?template=ID`: abre o modelo do sistema no montador (RLS de `kit_templates` decide).
  const kitTemplate = useKitTemplateMode(templateParam, loadKit);

  useKitOpenRevalidation({
    scope: hydratedScope,
    box: kitState.box,
    items: kitState.items,
    kitQuantity,
  });

  useEffect(() => {
    if (isHydrating || isRestoring.current) return;
    pushSnapshot({
      name: kitState.name,
      kitType: kitState.kitType,
      box: kitState.box,
      items: kitState.items,
      personalization: kitState.personalization,
      kitQuantity,
      identity: kitState.identity,
      notes: kitState.notes,
      flow: wizardState.flow,
      aiBriefing,
    });
  }, [
    kitState.name,
    kitState.kitType,
    kitState.box,
    kitState.items,
    kitState.personalization,
    kitState.identity,
    kitState.notes,
    kitQuantity,
    wizardState.flow,
    aiBriefing,
    pushSnapshot,
    isRestoring,
    isHydrating,
  ]);

  const undo = useCallback(() => {
    const snap = undoSnapshot();
    if (snap) {
      restoreKitSnapshot(snap);
      setAIBriefing(snap.aiBriefing);
    }
  }, [undoSnapshot, restoreKitSnapshot]);

  const redo = useCallback(() => {
    const snap = redoSnapshot();
    if (snap) {
      restoreKitSnapshot(snap);
      setAIBriefing(snap.aiBriefing);
    }
  }, [redoSnapshot, restoreKitSnapshot]);

  useEffect(() => {
    if (!kitIdParam) {
      // Saiu de /montar-kit?kit=X para /montar-kit sem remontar: limpa o estado da
      // hidratação anterior, senão salvar/autosave seguem bloqueados até recarregar.
      setIsHydrating(false);
      setHydrationError(null);
      setQuantityNeedsConfirmation(false);
      setHydratedScope(null);
      hydratedKitIdRef.current = null;
      return;
    }
    const scope = `${user?.id ?? 'anonymous'}:${kitIdParam}`;
    if (hydratedKitIdRef.current === scope) return;
    setIsHydrating(true);
    if (isLoadingKits || !user?.id) return;

    // A lista de kits é filtrada por user_id, então um coordenador abrindo o link
    // de um kit de outra pessoa não o encontrava aqui. O ref era marcado antes da
    // validação, o que impedia qualquer nova tentativa na mesma sessão.
    const fromList = savedKits.find((kit) => kit.id === kitIdParam);
    const hydrateRow = (row: CustomKitRow) => {
      const snapshot = toSavedKitSnapshot(row);
      if (!snapshot) {
        logger.warn('[kit-builder] Invalid saved kit snapshot:', kitIdParam);
        setHydrationError(
          'O rascunho contém campos incompletos ou inválidos. Revise o kit na biblioteca antes de salvar.',
        );
        toast.error('O rascunho do kit está em um formato inválido.');
        // Snapshot inválido é determinístico: marca o ref para o realtime de savedKits não repetir o toast.
        hydratedKitIdRef.current = scope;
        setIsHydrating(false);
        return;
      }
      hydratedKitIdRef.current = scope;

      const needsQuantity =
        typeof row.kit_quantity !== 'number' ||
        !Number.isSafeInteger(row.kit_quantity) ||
        row.kit_quantity < 1;
      loadKit(needsQuantity ? { ...snapshot, kitQuantity: 1 } : snapshot);
      setQuoteClient(snapshot.quoteClient);
      setAIBriefing(snapshot.aiBriefing);
      setCurrentKitId(row.id);
      setCurrentRevision(row.revision);
      setQuantityNeedsConfirmation(needsQuantity);
      setHydratedScope(scope);
      setHydrationError(null);
      if (originParam === 'manual' || originParam === 'template' || originParam === 'ai') {
        setKitOrigin(originParam);
      }
      setIsHydrating(false);
    };

    const notFoundMessage =
      'Kit não encontrado ou sem permissão de acesso. Se você recebeu este link de outra pessoa, peça que compartilhe o kit pela biblioteca.';
    const reportNotFound = () => {
      logger.warn('[kit-builder] Saved kit was not found or is no longer accessible:', kitIdParam);
      setHydrationError(notFoundMessage);
      toast.error('Kit não encontrado ou sem permissão de acesso.');
      // Só marca o ref depois de resolver, para uma nova tentativa ser possível.
      hydratedKitIdRef.current = null;
      setIsHydrating(false);
    };

    if (fromList) {
      hydrateRow(fromList);
      return;
    }

    let cancelled = false;
    void supabase
      .from('custom_kits')
      .select('*')
      .eq('id', kitIdParam)
      .maybeSingle<CustomKitRow>()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          logger.warn('[kit-builder] Saved kit lookup failed:', kitIdParam, error.message);
          setHydrationError(
            'Não foi possível carregar este kit agora. Verifique sua conexão e tente novamente.',
          );
          toast.error('Não foi possível carregar o kit. Tente novamente.');
          hydratedKitIdRef.current = null;
          setIsHydrating(false);
          return;
        }
        if (!data) {
          reportNotFound();
          return;
        }
        hydrateRow(data);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isLoadingKits,
    kitIdParam,
    user?.id,
    loadKit,
    originParam,
    savedKits,
    setKitOrigin,
    setAIBriefing,
    setQuoteClient,
  ]);

  // Kit que já veio preenchido (rascunho recuperado, ?kit= ou backup) tem
  // prioridade: o produto da URL não se mistura a ele.
  const hasDraftContent = kitState.items.length > 0 || !!kitState.box;
  const hasDraftContentRef = useRef(hasDraftContent);
  hasDraftContentRef.current = hasDraftContent;
  useKitProductParam(productIdParam, kitIdParam, addItem, setKitName, () =>
    hasDraftContentRef.current,
  );
  useKitValidConfetti(kitState.isValid, kitState.items.length, kitState.identity?.color);

  const pricing = calculateTotalKitPrice(
    kitState.box,
    kitState.items,
    kitState.personalization,
    kitQuantity,
  );

  const priceRefresh = useKitCatalogPriceRefresh(
    `${user?.id ?? 'anonymous'}:${kitIdParam ?? ''}:${currentKitId ?? ''}`,
    { refetchBoxes, refetchItems, loadKit, goToStep },
    { kitState, kitQuantity, flow: wizardState.flow, step: wizardState.currentStep },
  );

  const isHydrationBlocked = Boolean(
    isHydrating ||
    hydrationError ||
    (kitIdParam && hydratedScope !== `${user?.id ?? 'anonymous'}:${kitIdParam}`),
  );

  const handleSaveKit = useCallback(async () => {
    if (quantityNeedsConfirmation) {
      toast.error('Defina a quantidade do rascunho antes de salvar ou criar um orçamento.');
      return;
    }
    if (isHydrationBlocked) {
      toast.error(hydrationError ?? 'Aguarde o carregamento do kit salvo.');
      return;
    }
    if (!kitState.box && kitState.items.length === 0) {
      toast.error('Adicione uma caixa ou item antes de salvar o kit.');
      return;
    }
    // `isSaving` entra junto porque o atalho Ctrl+S (KitBuilderPage.tsx:186-189)
    // chama este handler sem olhar estado nenhum — o botão é `disabled`, o atalho
    // não. Num kit ainda não salvo, `kitId` é undefined nas duas chamadas e o RPC
    // insere duas vezes: dois kits iguais na lista do vendedor.
    if (isAutoSaving || isSaving) {
      toast.info(
        'O salvamento automático está em andamento. Aguarde a confirmação antes de salvar novamente.',
      );
      return;
    }
    cancelPendingSave();
    adoptedGenerationRef.current = newKitGenerationRef.current;
    try {
      const kitId = currentKitId || autoSavedKitId || undefined;
      const editVersionAtSave = currentEditVersion();
      const saved = await saveKit(kitState, kitQuantity, kitId, kitId ? currentRevision : null, {
        quoteClient,
        flow: wizardState.flow,
        aiBriefing,
      });
      // Resposta de um kit que o cliente abandonou (resetKit) não religa nada.
      if (adoptedGenerationRef.current !== newKitGenerationRef.current) return;
      acknowledgeManualSave(
        saved.id,
        saved.revision,
        user
          ? buildKitPersistencePayload(user.id, kitState, kitQuantity, {
              quoteClient,
              flow: wizardState.flow,
              aiBriefing,
            })
          : undefined,
        editVersionAtSave,
      );
      setCurrentKitId(saved.id);
      setCurrentRevision(saved.revision);
    } catch (error) {
      logger.warn('[kit-builder] Manual save failed:', error);
    }
  }, [
    autoSavedKitId,
    quantityNeedsConfirmation,
    isHydrationBlocked,
    hydrationError,
    acknowledgeManualSave,
    cancelPendingSave,
    currentKitId,
    currentRevision,
    isAutoSaving,
    isSaving,
    kitQuantity,
    kitState,
    quoteClient,
    wizardState.flow,
    aiBriefing,
    saveKit,
  ]);

  const handleAddToQuote = useCallback(
    async (...args: Parameters<typeof createQuote>) => {
      if (quantityNeedsConfirmation) {
        toast.error('Defina a quantidade do rascunho antes de salvar ou criar um orçamento.');
        return;
      }
      if (isHydrationBlocked) {
        toast.error(hydrationError ?? 'Aguarde o carregamento do kit salvo.');
        return;
      }
      return createQuote(...args);
    },
    [createQuote, quantityNeedsConfirmation, isHydrationBlocked, hydrationError],
  );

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
        setQuantityNeedsConfirmation(false);
      }
      setAIBriefing(suggestion);
      toast.success('Composição da IA aplicada', {
        description: 'Confira variantes, estoque, personalização e valores antes de continuar.',
      });
    },
    [applyAIComposition],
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
    [appendAIComposition],
  );

  const startFlow = useCallback(
    (flow: 'box-first' | 'items-first', origin?: KitOrigin) => {
      startNewFlow(flow, origin);
      setQuoteClient({});
      setAIBriefing(undefined);
      setIsLanding(false);
    },
    [startNewFlow],
  );

  const selectOccasion = useCallback(
    (nextOccasion: Occasion | null) => {
      setOccasion(nextOccasion);
      if (!nextOccasion) return;

      const metadata = OCCASIONS.find((item) => item.id === nextOccasion);
      if (!metadata) return;

      setKitType(metadata.suggestedKitType);
      setItemFilters({ ...itemFilters, search: metadata.itemKeywords[0] });
      setBoxFilters({ ...boxFilters, search: metadata.boxKeywords[0] });
    },
    [boxFilters, itemFilters, setBoxFilters, setItemFilters, setKitType],
  );

  const resetKitAndQuoteClient = useCallback(() => {
    // Solta o kit salvo: o que vier depois é um kit novo, sem gravar por cima
    // do antigo. A geração impede que respostas em voo do kit antigo voltem.
    newKitGenerationRef.current += 1;
    resetHistory();
    resetKit();
    setKitOrigin(undefined);
    setCurrentKitId(undefined);
    setCurrentRevision(null);
    setQuoteClient({});
    setAIBriefing(undefined);
    setOccasion(null);
    setIsLanding(false);
  }, [resetKit, setKitOrigin]);

  const restoreFromBackup = useCallback(
    // `flowOverride`: quem acabou de chamar startFlow() no mesmo tick passa o fluxo novo,
    // porque wizardState.flow desta closure ainda é o anterior (evita flow 'box-first' + passo 'items').
    (fullState: BackupFullState, flowOverride?: 'box-first' | 'items-first') => {
      restoreKitSnapshot({
        name: fullState.name,
        kitType: fullState.kitType,
        box: fullState.box,
        items: fullState.items,
        personalization: fullState.personalization,
        kitQuantity: fullState.qty,
        identity: fullState.identity ?? undefined,
        notes: fullState.notes,
        flow: flowOverride ?? wizardState.flow,
        aiBriefing,
      });
      // O backup carrega o que estava na tela; sem repor cliente, briefing e a
      // quantidade, o rascunho recuperado volta com os dados de outro kit.
      setQuantityNeedsConfirmation(false);
      if (fullState.quoteClient !== undefined) setQuoteClient(fullState.quoteClient);
      if (fullState.aiBriefing !== undefined) setAIBriefing(fullState.aiBriefing);
      if (fullState.kitId) setCurrentKitId(fullState.kitId);
      if (typeof fullState.revision === 'number') setCurrentRevision(fullState.revision);
      // A primeira gravação saiu e a resposta se perdeu: reenviar a mesma
      // operação evita um segundo kit no banco.
      if (fullState.pendingOperation) {
        restorePendingOperation(fullState.pendingOperation);
        if (fullState.pendingOperation.kitId) setCurrentKitId(fullState.pendingOperation.kitId);
      }
    },
    [
      restoreKitSnapshot,
      setKitQuantity,
      wizardState.flow,
      aiBriefing,
      restorePendingOperation,
    ],
  );

  return {
    state: {
      kitState,
      wizardState,
      kitQuantity,
      currentKitId,
      currentRevision,
      autoSavedKitId,
      availableBoxes,
      allAvailableBoxes,
      availableItems,
      allAvailableItems,
      isLoadingBoxes,
      isLoadingItems,
      boxError,
      itemError,
      refetchBoxes,
      refetchItems,
      isHydrating,
      hydrationError,
      quantityNeedsConfirmation,
      isLanding,
      boxFilters,
      itemFilters,
      setBoxFilters,
      setItemFilters,
      occasion,
      setOccasion,
      quoteClient,
      setQuoteClient,
      aiBriefing,
      /** Id do modelo aberto por `/montar-kit?template=ID`, so depois de carregado. */
      templateId: kitTemplate.templateId,
      isLoadingTemplate: kitTemplate.isLoadingTemplate,
    },
    actions: {
      setKitName,
      selectBox,
      clearBox,
      addItem,
      replaceItem,
      removeItem,
      clearItems,
      updateItemQuantity,
      updateItemVariant,
      reorderItems,
      setItemPersonalization,
      setBoxPersonalization,
      setKitQuantity,
      setIdentity,
      setNotes,
      goToStep,
      nextStep,
      prevStep,
      resetKit: resetKitAndQuoteClient,
      selectOccasion,
      undo,
      redo,
      canUndo,
      canRedo,
      handleSaveKit,
      retryAutoSave: retryLastSave,
      handleAddToQuote,
      applyAISuggestion,
      appendAISuggestion,
      startFlow,
      setKitOrigin,
      consumeUnloadBackup,
      persistUnloadBackup,
      restoreFromBackup,
      refreshCatalogPrices: priceRefresh.refresh,
    },
    meta: {
      isSaving,
      isAutoSaving,
      isCreatingQuote,
      lastSavedAt,
      autoSaveError,
      isConflictError,
      retryLastSave,
      pricing,
      priceRefresh,
    },
  };
}
