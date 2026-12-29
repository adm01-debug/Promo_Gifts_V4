import { getKitValidationIssues } from '@/lib/kit-builder/validate-composition';
import { rehydrateKitDimensions } from '@/lib/kit-builder/rehydrate-dimensions';
/**
 * Kit Builder Hook
 * Gerencia o estado completo do montador de kits
 * Queries are isolated in useKitBuilderQueries to prevent React fiber corruption.
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import {
  type KitBox,
  type KitItem,
  type KitState,
  type KitType,
  type KitIdentity,
  type KitPersonalization,
  type KitItemPersonalization,
  type KitBuilderStep,
  type KitBuilderFlow,
  type KitBuilderWizardState,
  type CompatibilityResult,
  type KitAIComposition,
  getKitItemLineId,
  normalizeKitItemLine,
  calculateTotalItemsVolume,
  calculateVolumeUsagePercent,
  summarizeKitWeight,
  calculateUsableVolume,
  checkItemFits,
  calculateTotalKitPrice,
} from '@/lib/kit-builder';
import {
  checkKitItemReplacement,
  replaceKitItemLine,
  carryPersonalizationToReplacement,
} from '@/lib/kit-builder/replace-item';
import { mergeAICompositionIntoKit } from '@/lib/kit-builder/merge-ai-composition';
import { useKitBuilderQueries } from '@/hooks/kit-builder/useKitBuilderQueries';
import type { KitSnapshot } from '@/hooks/kit-builder/useKitUndoRedo';
import type { KitOrigin } from '@/lib/kit-builder/types';
import {
  canAdvanceFromStep,
  canGoToStep,
  firstStepMissingSelection,
  getWizardSteps,
  type StepAdvanceContext,
} from '@/hooks/kit-builder/wizard-navigation';
import { usePersonalizationReview } from '@/hooks/kit-builder/personalization-review';

// ============================================
// HOOK PRINCIPAL
// ============================================

interface UseKitBuilderOptions {
  initialFlow?: KitBuilderFlow;
}

export function useKitBuilder({ initialFlow = 'box-first' }: UseKitBuilderOptions = {}) {
  // Estado do kit
  const [kitName, setKitName] = useState('');
  const [kitType, setKitType] = useState<KitType>('montado');
  const [selectedBox, setSelectedBox] = useState<KitBox | null>(null);
  /** Linha que vai sair na troca, para o catalogo avaliar o substituto no lugar dela. */
  const [replaceLineId, setReplaceLineId] = useState<string | null>(null);
  /** Ja esteve na personalizacao: a etapa fica alcancavel mesmo sem configuracao preenchida. */
  const personalizationVisitedRef = useRef(false);
  const [selectedItems, setSelectedItems] = useState<KitItem[]>([]);
  const [personalization, setPersonalization] = useState<KitPersonalization>({
    box: { enabled: false },
    items: {},
  });
  const [kitQuantity, setKitQuantityState] = useState(1);
  const [notes, setNotes] = useState('');
  const [identity, setIdentity] = useState<KitIdentity>({
    color: '#3B82F6',
    icon: 'Package',
    tag: '',
    description: '',
    isFavorite: false,
  });

  // Estado do wizard. The journey must be explicit: inferring it from the
  // current step makes a saved draft ambiguous and broke the items-first UI.
  const [flow, setFlow] = useState<KitBuilderFlow>(initialFlow);
  const [currentStep, setCurrentStep] = useState<KitBuilderStep>(
    initialFlow === 'items-first' ? 'items' : 'box',
  );
  const {
    personalizationReviewed,
    personalizationEverReviewed,
    markReviewed,
    resetReview,
    setItemPersonalization,
    setBoxPersonalization,
    replacePersonalization,
  } = usePersonalizationReview(personalization, setPersonalization, selectedItems);
  const [kitOrigin, setKitOrigin] = useState<KitOrigin | undefined>(undefined);

  // Queries isoladas em hook separado
  const {
    availableBoxes,
    availableItems,
    completeBoxCatalog,
    completeItemCatalog,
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
  } = useKitBuilderQueries();

  // ============================================
  // CÁLCULOS DERIVADOS
  // ============================================

  const kitState = useMemo((): KitState => {
    const totalItemsVolume = calculateTotalItemsVolume(selectedItems);
    const boxVolume = selectedBox?.internalVolume || 0;
    const usableVolume = selectedBox ? calculateUsableVolume(selectedBox) : 0;
    const availableVolume = Math.max(0, usableVolume - totalItemsVolume);
    const volumeUsagePercent = calculateVolumeUsagePercent(totalItemsVolume, boxVolume);

    const { totalWeightGrams: totalWeight, itemsWeightGrams: itemsWeight } = summarizeKitWeight(
      selectedItems,
      selectedBox,
    );

    const pricing = calculateTotalKitPrice(
      selectedBox,
      selectedItems,
      personalization,
      kitQuantity,
    );

    const validationIssues = getKitValidationIssues({
      name: kitName,
      box: selectedBox,
      items: selectedItems,
      personalization,
      kitQuantity,
      volumeUsagePercent,
      itemsWeight,
    });
    const validationErrors = validationIssues.map((issue) => issue.message);

    return {
      name: kitName,
      kitType,
      origin: kitOrigin,
      box: selectedBox,
      items: selectedItems,
      personalization,
      identity,
      notes,
      totalItemsVolume,
      availableVolume,
      volumeUsagePercent,
      totalWeight,
      boxPrice: pricing.boxPrice,
      itemsPrice: pricing.itemsPrice,
      personalizationPrice: pricing.personalizationPrice,
      totalPrice: pricing.total,
      isValid: validationErrors.length === 0,
      validationErrors,
      validationIssues,
    };
  }, [
    kitName,
    kitType,
    kitOrigin,
    selectedBox,
    selectedItems,
    personalization,
    kitQuantity,
    identity,
    notes,
  ]);

  /**
   * Revisao do kit: a personalizacao conta como vista assim que qualquer parte
   * dela tem gravacao ligada. O "visto" por clique em Continuar nao sobrevive a
   * troca de etapa (volta de "Trocar item") nem a mudanca de percurso, e o
   * vendedor ficava preso sem chegar ao resumo de um kit que ja estava pronto.
   * Kit salvo antigo importa a personalizacao sem ter passado pela tela.
   */
  const personalizationTouched = useMemo(() => {
    const items = Object.values(personalization.items ?? {});
    if (items.some((config) => config?.enabled)) return true;
    return Boolean(personalization.box?.enabled);
  }, [personalization]);
  const personalizationSeen = personalizationReviewed || personalizationTouched;
  const personalizationSeenRef = useRef(personalizationSeen);
  useEffect(() => {
    if (personalizationSeen) personalizationSeenRef.current = true;
  }, [personalizationSeen]);
  const resetPersonalizationSeen = useCallback(() => {
    personalizationSeenRef.current = false;
    resetReview();
  }, [resetReview]);

  const completedSteps = useMemo((): KitBuilderStep[] => {
    const steps: KitBuilderStep[] = [];
    if (selectedBox) steps.push('box');
    if (selectedItems.length > 0) steps.push('items');
    if (personalizationSeenRef.current) steps.push('personalization');
    return steps;
  }, [selectedBox, selectedItems.length, personalizationSeen]);

  const stepAdvanceContext = useMemo(
    (): StepAdvanceContext => ({
      hasBox: selectedBox !== null,
      selectedItemsCount: selectedItems.length,
      volumeUsagePercent: kitState.volumeUsagePercent,
      hasIncompatibleItem:
        kitState.validationIssues?.some((issue) => issue.code === 'item_incompatible') ?? false,
      hasPersonalizationIssue:
        kitState.validationIssues?.some((issue) => issue.target === 'personalization') ?? false,
      hasNonPersonalizationIssue:
        kitState.validationIssues?.some((issue) => issue.target !== 'personalization') ?? false,
    }),
    [selectedBox, selectedItems.length, kitState],
  );

  const wizardState = useMemo((): KitBuilderWizardState => {
    const canProceed = canAdvanceFromStep(currentStep, stepAdvanceContext);

    return {
      currentStep,
      completedSteps,
      canProceed,
      flow,
    };
  }, [currentStep, completedSteps, stepAdvanceContext, flow]);

  // ============================================
  // AÇÕES
  // ============================================

  const selectBox = useCallback(
    (box: KitBox) => {
      const changedBox = selectedBox?.id !== box.id;
      setSelectedBox(box);
      if (!changedBox) return;
      // Trocar a embalagem invalida a personalização cotada para a anterior: a
      // área, a técnica e o preço foram calculados para outro produto. Manter a
      // configuração fazia o orçamento cobrar gravação de uma área que não
      // existe na caixa nova. O gate de `validate-composition` volta a exigir
      // técnica, área e preço antes de revisar.
      const { techniqueId, positionCode, positionName, position } = personalization.box;
      if (!techniqueId && !positionCode && !positionName && !position) return;
      toast.warning('Personalização da caixa precisa ser refeita', {
        description:
          'A área, a técnica e o preço da gravação são da embalagem anterior e não valem para esta.',
      });
      setPersonalization((current) => ({
        ...current,
        box: { enabled: current.box.enabled, artworkUrl: current.box.artworkUrl },
      }));
    },
    [selectedBox, personalization.box],
  );

  const clearBox = useCallback(() => {
    setSelectedBox(null);
    // Items-first is a supported journey. Changing the packaging must not
    // silently discard the composition or item-level personalization.
    setPersonalization((current) => ({ ...current, box: { enabled: false } }));
  }, []);

  const setKitQuantity = useCallback((quantity: number) => {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      toast.warning('Quantidade inválida', {
        description: 'A quantidade de kits deve ser um número inteiro maior que zero.',
      });
      return;
    }
    setKitQuantityState(quantity);
  }, []);

  const addItem = useCallback(
    (item: KitItem): CompatibilityResult => {
      if (!selectedBox) {
        setSelectedItems((previous) => {
          const nextItem = normalizeKitItemLine({ ...item, quantity: 1 });
          const existingIndex = previous.findIndex(
            (candidate) => getKitItemLineId(candidate) === getKitItemLineId(nextItem),
          );
          if (existingIndex < 0) return [...previous, nextItem];
          return previous.map((candidate, index) =>
            index === existingIndex
              ? { ...candidate, quantity: candidate.quantity + 1 }
              : candidate,
          );
        });
        return {
          fits: true,
          reason: 'Item adicionado. A compatibilidade será validada após a escolha da caixa.',
        };
      }

      const normalizedItem = normalizeKitItemLine({ ...item, quantity: 1 });
      const existingIndex = selectedItems.findIndex(
        (candidate) => getKitItemLineId(candidate) === getKitItemLineId(normalizedItem),
      );
      if (existingIndex >= 0) {
        const updatedItems = [...selectedItems];
        const newQuantity = updatedItems[existingIndex].quantity + 1;

        const result = checkItemFits(
          normalizedItem,
          selectedBox,
          selectedItems.filter((_, i) => i !== existingIndex),
          newQuantity,
        );

        if (result.fits) {
          updatedItems[existingIndex] = {
            ...updatedItems[existingIndex],
            quantity: newQuantity,
          };
          setSelectedItems(updatedItems);
        }

        return result;
      }

      const result = checkItemFits(normalizedItem, selectedBox, selectedItems, 1);

      if (result.fits) {
        setSelectedItems((prev) => [...prev, normalizedItem]);
      }

      return result;
    },
    [selectedBox, selectedItems],
  );

  /** Troca a linha preservando quantidade e arte; antes (remove+add) voltava a 1 un. e perdia a arte. */
  const replaceItem = useCallback(
    (oldItemId: string, newItem: KitItem): CompatibilityResult => {
      const result = checkKitItemReplacement(selectedItems, selectedBox, oldItemId, newItem);
      if (!result.fits) return result;

      setSelectedItems((prev) => replaceKitItemLine(prev, oldItemId, newItem));
      setPersonalization((prev) => carryPersonalizationToReplacement(prev, oldItemId, newItem));
      return result;
    },
    [selectedBox, selectedItems],
  );

  // Espelhos para `removeItem` poder desfazer sem depender da identidade dos
  // estados (manter deps vazias evita invalidar memoizacoes a cada digitacao).
  const selectedItemsRef = useRef(selectedItems);
  selectedItemsRef.current = selectedItems;
  const personalizationRef = useRef(personalization);
  personalizationRef.current = personalization;

  /**
   * ACH-073: reduzir a quantidade de 1 remove a linha e a personalizacao dela sem
   * aviso. O item volta para a posicao original e a personalizacao e restaurada
   * quando o vendedor escolhe "Desfazer" no toast.
   */
  const removeItem = useCallback((itemId: string) => {
    const matchesLine = (item: KitItem) => getKitItemLineId(item) === itemId;
    const index = selectedItemsRef.current.findIndex(matchesLine);
    const removedItem = index >= 0 ? selectedItemsRef.current[index] : undefined;
    // Snapshots antigos chaveiam a personalizacao pelo id do produto; limpar as duas
    // chaves evita configuracao orfa no rascunho.
    const clearedKeys = removedItem
      ? Array.from(new Set([itemId, removedItem.id, removedItem.lineId].filter(Boolean) as string[]))
      : [itemId];
    const removedPersonalization: Record<string, KitItemPersonalization> = {};
    clearedKeys.forEach((key) => {
      const config = personalizationRef.current.items[key];
      if (config) removedPersonalization[key] = config;
    });

    setSelectedItems((prev) => prev.filter((item) => !matchesLine(item)));
    setPersonalization((prev) => {
      const nextItems = { ...prev.items };
      clearedKeys.forEach((key) => delete nextItems[key]);
      return { ...prev, items: nextItems };
    });

    if (!removedItem) return;

    const restoredKeys = Object.keys(removedPersonalization);

    toast('Item removido', {
      description: restoredKeys.length > 0
        ? 'A personalizacao configurada foi removida junto.'
        : undefined,
      action: {
        label: 'Desfazer',
        onClick: () => {
          setSelectedItems((prev) => {
            if (prev.some(matchesLine)) return prev;
            const next = [...prev];
            next.splice(Math.min(index, next.length), 0, removedItem);
            return next;
          });
          if (restoredKeys.length > 0) {
            setPersonalization((prev) => ({
              ...prev,
              items: { ...prev.items, ...removedPersonalization },
            }));
          }
        },
      },
    });
  }, []);

  /** Clears every selected item and its personalization. Box and identity are preserved. */
  const clearItems = useCallback(() => {
    setSelectedItems([]);
    setPersonalization((prev) => ({ ...prev, items: {} }));
  }, []);

  const updateItemQuantity = useCallback(
    (itemId: string, quantity: number) => {
      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        toast.warning('Quantidade inválida', {
          description: 'Use um número inteiro maior que zero ou remova o item.',
        });
        return;
      }

      if (selectedBox) {
        const item = selectedItems.find((candidate) => getKitItemLineId(candidate) === itemId);
        if (item && quantity > item.quantity) {
          const otherItems = selectedItems.filter(
            (candidate) => getKitItemLineId(candidate) !== itemId,
          );
          const result = checkItemFits(item, selectedBox, otherItems, quantity);
          if (!result.fits) {
            toast.warning('Volume excedido', {
              description: result.reason || 'Essa quantidade não cabe na caixa selecionada.',
            });
            return;
          }
        }
      }

      setSelectedItems((prev) =>
        prev.map((item) => (getKitItemLineId(item) === itemId ? { ...item, quantity } : item)),
      );
    },
    [selectedBox, selectedItems],
  );

  const updateItemVariant = useCallback(
    (
      itemId: string,
      variantData: {
        id: string;
        color: { name: string; hex?: string };
        size?: string;
        sku?: string;
        imageUrl?: string | null;
        price?: number;
      },
    ) => {
      const currentItem = selectedItems.find((candidate) => getKitItemLineId(candidate) === itemId);
      if (!currentItem) return;
      const previousLineId = getKitItemLineId(currentItem);
      const nextLineId = `${currentItem.id}:${variantData.id}`;
      const hasExistingTarget = selectedItems.some(
        (candidate) =>
          getKitItemLineId(candidate) === nextLineId &&
          getKitItemLineId(candidate) !== previousLineId,
      );

      setSelectedItems((prev) =>
        prev.flatMap((item) => {
          if (getKitItemLineId(item) !== itemId) return [item];
          const updated = {
            ...item,
            lineId: nextLineId,
            selectedVariantId: variantData.id,
            selectedColor: variantData.color,
            selectedSize: variantData.size || undefined,
            ...(variantData.sku && { sku: variantData.sku }),
            ...(variantData.imageUrl !== undefined && { imageUrl: variantData.imageUrl }),
            ...(variantData.price !== undefined && { price: variantData.price }),
          };
          if (!hasExistingTarget) return [updated];

          // Selecting a variant already present in this kit must combine the
          // quantity, never create an ambiguous duplicate composition line.
          return [];
        }),
      );

      setSelectedItems((prev) =>
        prev.map((item) =>
          hasExistingTarget &&
          getKitItemLineId(item) === nextLineId &&
          previousLineId !== nextLineId
            ? { ...item, quantity: item.quantity + currentItem.quantity }
            : item,
        ),
      );
      setPersonalization((prev) => {
        const config = prev.items[previousLineId] ?? prev.items[currentItem.id];
        if (!config || previousLineId === nextLineId || prev.items[nextLineId]) return prev;
        const {
          [previousLineId]: _legacyLine,
          [currentItem.id]: _legacyProduct,
          ...items
        } = prev.items;
        return { ...prev, items: { ...items, [nextLineId]: config } };
      });
    },
    [selectedItems],
  );

  const updateItemColor = useCallback((itemId: string, color: { name: string; hex?: string }) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        getKitItemLineId(item) === itemId ? { ...item, selectedColor: color } : item,
      ),
    );
  }, []);

  const toggleOptionalItem = useCallback((itemId: string, optionalItem?: KitItem) => {
    setSelectedItems((prev) => {
      const exists = prev.find((item) => getKitItemLineId(item) === itemId);
      if (exists) {
        return prev.filter((candidate) => getKitItemLineId(candidate) !== itemId);
      }
      if (optionalItem) {
        return [...prev, normalizeKitItemLine({ ...optionalItem, quantity: 1 })];
      }
      return prev;
    });
  }, []);

  const goToStep = useCallback(
    (step: KitBuilderStep) => {
      // Personalização já revisada segue navegável mesmo pendente (ex.: volta de "Trocar item").
      // O resumo nao tem edicao propria: abrir para conferir o que foi montado e
      // possivel assim que a base do kit (caixa e itens) existe; o proprio resumo
      // mostra o que falta. Sem isso o atalho "Revisar" fica inerte.
      const basePronta = step === 'summary' && kitState.box != null && kitState.items.length > 0;
      // Atalhos "Corrigir"/"Revisar" (checklist) precisam alcancar a personalizacao
      // enquanto ela ainda esta pendente: abrir para ver o que falta e o caminho
      // normal depois que caixa e itens ja existem.
      const baseParaPersonalizar = kitState.box != null && kitState.items.length > 0;
      const reachable =
        canGoToStep(step, currentStep, completedSteps, flow) ||
        (step === 'personalization' && baseParaPersonalizar) ||
        basePronta;
      if (!reachable) return;
      setCurrentStep(step);
      // Entrar e sair do passo (ex.: "Trocar item") nao pode prende-lo nas etapas
      // anteriores: um passo ja alcancado fica alcancavel pelo resto do fluxo.
      if (step === 'personalization') personalizationVisitedRef.current = true;

    },
    [completedSteps, currentStep, flow, personalizationEverReviewed, kitState, markReviewed],
  );

  const nextStep = useCallback(() => {
    const steps = getWizardSteps(flow);
    const currentIndex = steps.indexOf(currentStep);
    const canAdvance = canAdvanceFromStep(currentStep, stepAdvanceContext);
    if (canAdvance && currentIndex < steps.length - 1) {
      if (currentStep === 'personalization') markReviewed();
      setCurrentStep(steps[currentIndex + 1]);
    }
  }, [currentStep, flow, stepAdvanceContext, markReviewed]);

  const prevStep = useCallback(() => {
    const steps = getWizardSteps(flow);
    const currentIndex = steps.indexOf(currentStep);
    if (currentIndex > 0) {
      setCurrentStep(steps[currentIndex - 1]);
    }
  }, [currentStep, flow]);

  const reorderItems = useCallback((fromIndex: number, toIndex: number) => {
    setSelectedItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const resetKit = useCallback(() => {
    setKitName('');
    setKitType('montado');
    setSelectedBox(null);
    setSelectedItems([]);
    setPersonalization({ box: { enabled: false }, items: {} });
    setKitQuantityState(1);
    setNotes('');
    setIdentity({ color: '#3B82F6', icon: 'Package', tag: '', description: '', isFavorite: false });
    resetReview();
    setCurrentStep(flow === 'items-first' ? 'items' : 'box');
  }, [flow, resetPersonalizationSeen]);

  const startNewFlow = useCallback(
    (nextFlow: KitBuilderFlow, origin?: KitOrigin) => {
      setKitName('');
      setKitType('montado');
      setSelectedBox(null);
      setSelectedItems([]);
      setPersonalization({ box: { enabled: false }, items: {} });
      setKitQuantityState(1);
      setNotes('');
      setIdentity({
        color: '#3B82F6',
        icon: 'Package',
        tag: '',
        description: '',
        isFavorite: false,
      });
      resetReview();
      setKitOrigin(origin);
      setFlow(nextFlow);
      setCurrentStep(nextFlow === 'items-first' ? 'items' : 'box');
    },
    [resetPersonalizationSeen],
  );

  /**
   * Troca a ordem das etapas sem perder caixa nem itens. `startNewFlow` limpa o
   * kit de proposito (proposta nova), entao nao serve para reordenar um kit em
   * montagem: aqui so o fluxo e o passo mudam.
   */
  const switchFlow = useCallback(
    (nextFlow: KitBuilderFlow) => {
      // Trocar o percurso recomeca a sequencia de etapas: preservar a etapa atual
      // deixaria a tela parada no meio de uma ordem que a pessoa acabou de mudar.
      setFlow(nextFlow);
      setCurrentStep(getWizardSteps(nextFlow)[0]);
    },
    [],
  );

  /** Load a saved kit (from custom_kits JSONB snapshots) into the wizard */
  const loadKit = useCallback(
    (data: {
      name: string;
      kitType: KitType;
      box: KitBox | null;
      items: KitItem[];
      personalization: KitPersonalization;
      kitQuantity: number;
      identity?: KitIdentity;
      notes?: string;
      flow?: KitBuilderFlow;
    }) => {
      setKitName(data.name);
      setKitType(data.kitType);
      // Kit salvo antes da marca `dimensionsKnown` traz medida estimada: com o
      // catalogo em maos a linha adota a medida real (e a marca) atual.
      const catalogItems = completeItemCatalog as KitItem[];
      const catalogBoxes = completeBoxCatalog as KitBox[];
      setSelectedBox(
        data.box ? (rehydrateKitDimensions([data.box], catalogBoxes)[0] ?? data.box) : null,
      );
      const normalizedItems = rehydrateKitDimensions(
        data.items.map(normalizeKitItemLine),
        catalogItems,
      );
      // Gravacao gravada na chave antiga (id sem a variacao) passa para a linha
      // canonica: manter as duas colocava a mesma gravacao em dobro.
      const normalizedPersonalizations = {
        ...(data.personalization || { box: { enabled: false }, items: {} }),
      };
      const migrated: Record<string, typeof normalizedPersonalizations.items[string]> = {};
      normalizedItems.forEach((item) => {
        const lineId = getKitItemLineId(item);
        const config =
          normalizedPersonalizations.items[lineId] ?? normalizedPersonalizations.items[item.id];
        if (config) migrated[lineId] = config;
      });
      normalizedPersonalizations.items = migrated;
      setSelectedItems(normalizedItems);
      setPersonalization(normalizedPersonalizations);
      setKitQuantityState(
        Number.isSafeInteger(data.kitQuantity) && data.kitQuantity > 0 ? data.kitQuantity : 1,
      );
      setNotes(data.notes || '');
      if (data.identity) {
        setIdentity({
          color: data.identity.color || '#3B82F6',
          icon: data.identity.icon || 'Package',
          tag: data.identity.tag || '',
          description: data.identity.description || '',
          isFavorite: data.identity.isFavorite ?? false,
        });
      }
      if (data.flow === 'box-first' || data.flow === 'items-first') {
        setFlow(data.flow);
      }
      markReviewed();
      setCurrentStep('summary');
    },
    [markReviewed, completeItemCatalog, completeBoxCatalog],
  );

  /**
   * Restaura um snapshot completo (undo/redo). Diferente de `loadKit`, NÃO
   * força o passo "summary" — undo/redo preserva o passo atual do usuário.
   */
  const restoreKitSnapshot = useCallback(
    (snap: KitSnapshot) => {
      const nextFlow = snap.flow === 'box-first' || snap.flow === 'items-first' ? snap.flow : flow;
      // Desfazer/restaurar pode trocar o percurso: se a etapa atual nao existe no
      // novo percurso ou ficou sem a selecao que a habilita, volta para ela.
      const steps = getWizardSteps(nextFlow);
      const alvo = steps.includes(currentStep) ? currentStep : steps[0];
      const proxima = firstStepMissingSelection(nextFlow, alvo, snap);
      setKitName(snap.name);
      setKitType(snap.kitType);
      setSelectedBox(snap.box);
      setSelectedItems(snap.items.map(normalizeKitItemLine));
      if (proxima !== currentStep) setCurrentStep(proxima);
      replacePersonalization(snap.personalization ?? { box: { enabled: false }, items: {} });
      setKitQuantityState(
        Number.isSafeInteger(snap.kitQuantity) && snap.kitQuantity > 0 ? snap.kitQuantity : 1,
      );
      setNotes(snap.notes || '');
      if (snap.identity) setIdentity(snap.identity);
      if (snap.flow === 'box-first' || snap.flow === 'items-first') setFlow(snap.flow);
    },
    [replacePersonalization, currentStep, flow],
  );

  const applyAIComposition = useCallback(
    (composition: KitAIComposition, requestedQuantity?: number) => {
      setKitName(composition.name);
      setKitType(composition.kitType);
      setSelectedBox(composition.box);
      setSelectedItems(composition.items.map(normalizeKitItemLine));
      setPersonalization({ box: { enabled: false }, items: {} });
      setNotes('');
      if (requestedQuantity && Number.isSafeInteger(requestedQuantity) && requestedQuantity > 0) {
        setKitQuantityState(requestedQuantity);
      }
      resetReview();
      setFlow('items-first');
      setCurrentStep('items');
    },
    [resetReview],
  );

  /**
   * Adds an AI-suggested composition to the kit that already exists instead of
   * replacing it. Returns which lines were accepted and which did not fit, so the
   * UI can be explicit about what was actually added.
   */
  const appendAIComposition = useCallback(
    (composition: KitAIComposition) => {
      const merged = mergeAICompositionIntoKit(
        selectedItems,
        composition.items,
        selectedBox,
        (item, others, quantity) =>
          selectedBox
            ? checkItemFits(item, selectedBox, others, quantity)
            : { fits: true, reason: '' },
      );

      setSelectedItems(merged.items);
      resetPersonalizationSeen();
      return merged;
    },
    [resetReview, selectedBox, selectedItems],
  );

  // ============================================
  // FILTROS COM COMPATIBILIDADE
  // ============================================

  const itemsWithCompatibility = useMemo(() => {
    if (!selectedBox)
      return availableItems.map((item) => ({
        ...item,
        compatibility: null as CompatibilityResult | null,
      }));

    // Troca em andamento: a linha que vai sair nao entra na conta do substituto,
    // senao o catalogo mostra como "nao cabe" justamente o item que substitui.
    const replaced = selectedItems.find((item) => getKitItemLineId(item) === replaceLineId);
    const kept = replaced ? selectedItems.filter((item) => item !== replaced) : selectedItems;
    return availableItems.map((item) => {
      const compatibility = checkItemFits(item, selectedBox, kept, replaced?.quantity ?? 1);
      return { ...item, compatibility };
    });
  }, [availableItems, selectedBox, selectedItems, replaceLineId]);

  const filteredItems = useMemo(() => {
    let items = itemsWithCompatibility;

    if (itemFilters.onlyFitting) {
      items = items.filter((item) => item.compatibility?.fits !== false);
    }

    if (itemFilters.maxVolume) {
      items = items.filter((item) => item.volume <= (itemFilters.maxVolume || Infinity));
    }

    if (itemFilters.category) {
      const categoryFilter = itemFilters.category.toLowerCase();
      items = items.filter((item) => item.category?.toLowerCase().includes(categoryFilter));
    }

    if (itemFilters.material) {
      const materialFilter = itemFilters.material.toLocaleLowerCase('pt-BR');
      items = items.filter((item) =>
        item.material?.toLocaleLowerCase('pt-BR').includes(materialFilter),
      );
    }

    if (Number.isFinite(itemFilters.minPrice)) {
      items = items.filter((item) => item.price >= (itemFilters.minPrice ?? 0));
    }
    if (Number.isFinite(itemFilters.maxPrice)) {
      items = items.filter((item) => item.price <= (itemFilters.maxPrice ?? Infinity));
    }

    if (itemFilters.sort === 'price-asc') {
      items = [...items].sort(
        (a, b) =>
          a.price - b.price || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id),
      );
    }
    if (itemFilters.sort === 'price-desc') {
      items = [...items].sort(
        (a, b) =>
          b.price - a.price || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id),
      );
    }
    if (itemFilters.sort === 'name')
      items = [...items].sort(
        (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id),
      );

    return items;
  }, [itemsWithCompatibility, itemFilters]);

  // ============================================
  // RETURN
  // ============================================

  return {
    kitState,
    wizardState,
    kitQuantity,
    availableBoxes,
    availableItems: filteredItems,
    replaceLineId,
    setReplaceLineId,
    allAvailableBoxes: completeBoxCatalog,
    allAvailableItems: completeItemCatalog,
    isLoadingBoxes,
    isLoadingItems,
    boxError,
    itemError,
    refetchBoxes,
    refetchItems,
    boxFilters,
    setBoxFilters,
    itemFilters,
    setItemFilters,
    setKitName,
    setKitType,
    selectBox,
    clearBox,
    addItem,
    replaceItem,
    removeItem,
    clearItems,
    updateItemQuantity,
    updateItemColor,
    updateItemVariant,
    toggleOptionalItem,
    reorderItems,
    setItemPersonalization,
    setBoxPersonalization,
    setKitQuantity,
    setIdentity,
    setNotes,
    setFlow,
    goToStep,
    nextStep,
    prevStep,
    resetKit,
    startNewFlow,
    switchFlow,
    setKitOrigin,
    loadKit,
    restoreKitSnapshot,
    applyAIComposition,
    appendAIComposition,
    flow,
  };
}
