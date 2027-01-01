/**
 * useQuoteBuilderState — Estado centralizado do QuoteBuilder
 * Extrai toda a lógica de estado, cálculos e ações do QuoteBuilderPage.
 */

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import {
  useAutoSaveQuote,
  useQuoteItems,
  useQuotes,
  useSellerDiscountLimits,
  type Quote,
  type QuoteItem,
} from '@/hooks/quotes';
import { useQuery } from '@tanstack/react-query';
import { useQuoteBuilderCalcs } from '@/hooks/quotes/useQuoteBuilderCalcs';
import { supabase } from '@/integrations/supabase/client';
import type { ConflictInfo } from '@/hooks/quotes/useQuoteConcurrencyGuard';
import { toast } from 'sonner';
import { blockIfDiscountBeyondApproval, exceedsThreshold } from './discount-approval-guard';
import { blockIfStalePricesUnconfirmed } from './stale-price-guard';
import { sanitizeError } from '@/lib/security/sanitize-error';
import {
  validateQuoteForm,
  QUOTE_FIELD_LABELS,
  findItemsBelowMinQuantity,
  formatMinQuantityViolations,
} from '@/lib/validations';
import { rascunhoRestauradoEValido } from '@/lib/quotes/quoteDraftRecovery';
import { useFreightPlanOptions } from '@/hooks/quotes/useFreightPlanOptions';
import { toStoredFreightPlan } from '@/lib/freight/planSchema';
import type { FreightPlan } from '@/lib/freight';
import { applyRestoredDraft } from '@/lib/quotes/applyRestoredDraft';
import { DEFAULT_QUOTE_VALIDITY_DAYS, defaultQuoteValidUntil } from '@/lib/quotes/validity';
import { useAuth } from '@/contexts/AuthContext';
import type { ExternalVariantStock } from '@/hooks/products';
import { useDebounce } from '@/hooks/common';
import type {
  SelectedCompanyInfo,
  SelectedContactInfo,
} from '@/components/quotes/CompanyContactSelector';
import { getPriceFreshness } from '@/utils/price-freshness';
import * as QuoteCalc from '@/logic/quotes/calculations';
import { calculateMarkedSubtotal } from './quoteHelpers';
import { isValidQuoteTransition, getQuoteStatusLabel } from '@/lib/quote-status-config';
import type { QuoteStatus } from '@/types/quote';
import { logger } from '@/lib/logger';
import { useQuoteValidUntil } from './useQuoteBuilderState.validity';
import { useQuoteValidityDays } from './useCommercialRules';
import { trackQuoteHandoff } from '@/lib/telemetry/quoteHandoffTelemetry';
import { useQuoteDeliveryHandlers } from './useQuoteDeliveryHandlers';
import {
  findSublimacaoEmPecaColorida,
  mensagemSublimacaoComNomes,
  TOAST_ID_SUBLIMACAO_EM_PECA_COLORIDA,
} from '@/lib/personalization/sublimacao-so-branca';

import {
  syncValidityDaysFromDate,
  loadQuoteSearchProducts,
  useQuoteBuilderSteps,
  firstPendingQuoteStep,
  buildSimulatorQuoteItem,
  mapCartItemsToQuoteItems,
  mapCollectionProductsToQuoteItems,
  parseUrlItemsParam,
  buildUrlParamQuoteItem,
  applyLoadedQuote,
  type Product,
} from './useQuoteBuilderState.helpers';

export function useQuoteBuilderState() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: quoteId } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = Boolean(quoteId);

  const { user } = useAuth();
  const { createQuote, updateQuote, fetchQuote, isLoading: quotesLoading } = useQuotes();

  const { myApprovalThreshold: maxDiscountPercent, myBlockingThreshold } =
    useSellerDiscountLimits();

  // ── State ──
  const [clientId, setClientId] = useState('');
  const [contactId, setContactId] = useState('');
  const [companyInfo, setCompanyInfo] = useState<SelectedCompanyInfo | null>(null);
  const [contactInfo, setContactInfo] = useState<SelectedContactInfo | null>(null);

  // QBP-08 FIX: rastrear versão carregada do quote para ativar o lock server-side
  const quoteVersionRef = useRef<number | null>(null);

  // Detecção de concorrência: armazena updated_at ao abrir o orçamento
  const baselineUpdatedAtRef = useRef<string | null>(null);
  // BUG-011: Prevents double-submit when the user clicks "Save" twice rapidly
  const isSavingRef = useRef(false);
  const [conflictInfo, setConflictInfo] = useState<ConflictInfo | null>(null);
  const pendingSaveStatusRef = useRef<'draft' | 'pending_approval' | 'pending'>('draft');
  const pendingSellerNotesRef = useRef<string | undefined>(undefined);
  const maxValidityDays = useQuoteValidityDays();
  const [chosenValidityDays, setValidityDays] = useState(String(DEFAULT_QUOTE_VALIDITY_DAYS));
  const [validUntil, setValidUntil] = useQuoteValidUntil(maxValidityDays);
  // o prazo exibido acompanha a data que será gravada
  const validityDays = validUntil
    ? syncValidityDaysFromDate(validUntil, maxValidityDays)
    : chosenValidityDays;
  const [discountType, setDiscountType] = useState<'amount' | 'percent'>('percent');
  const [discountValue, setDiscountValue] = useState(0);
  const [negotiationMarkup, setNegotiationMarkup] = useState(0);
  const [notes, setNotes] = useState('');
  const {
    items,
    setItems,
    activeItemIndex,
    setActiveItemIndex,
    expandedItems,
    setExpandedItems,
    toggleExpanded,
    addProductWithColor: addProductWithColorInternal,
    updateItemQuantity,
    updateItemPrice,
    removeItem,
    handlePersonalizationsChange,
    handleMockupUrlsChange,
    confirmItemPrice,
  } = useQuoteItems();

  const [quoteNumber, setQuoteNumber] = useState('');
  const [currentStatus, setCurrentStatus] = useState('draft');

  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'data' | 'prazo'>('prazo');
  const [deliveryDate, setDeliveryDate] = useState<Date | undefined>(undefined);
  const [estimatedDeliveryDays, setEstimatedDeliveryDays] = useState<number | null>(null);
  const [shippingType, setShippingType] = useState('');
  const [shippingCost, setShippingCost] = useState(0);
  const freightPlan = useFreightPlanOptions();
  const {
    freightMixMode,
    setFreightMixMode,
    showFreightPlanToClient,
    setShowFreightPlanToClient,
    resetFreightPlanOptions,
  } = freightPlan;
  const [freightPlanValue, setFreightPlanValue] = useState<FreightPlan | null>(null);

  // QBP-07 FIX: defer shippingType restore via state+useEffect com cleanup
  // Evita chamar setShippingType em componente desmontado (setTimeout sem cleanup)
  const [pendingShippingTypeRestore, setPendingShippingTypeRestore] = useState<string | null>(null);
  // Sinaliza ao QuoteAutoSave que o rascunho terminou de ser restaurado (rebaseline do "não salvo").
  const [draftRestoredAt, setDraftRestoredAt] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!pendingShippingTypeRestore) return;
    let mounted = true;
    const id = setTimeout(() => {
      if (mounted) {
        setShippingType(pendingShippingTypeRestore);
        setPendingShippingTypeRestore(null);
        setDraftRestoredAt(Date.now());
      }
    }, 0);
    return () => {
      mounted = false;
      clearTimeout(id);
    };
  }, [pendingShippingTypeRestore]);

  const { handleDeliveryModeChange, handleDeliveryDateChange, handleShippingTypeChange } =
    useQuoteDeliveryHandlers({
      setDeliveryMode,
      setDeliveryTime,
      setDeliveryDate,
      setShippingType,
      setShippingCost,
      shippingCost,
    });

  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductForColor, setSelectedProductForColor] = useState<Product | null>(null);

  const [loadingQuote, setLoadingQuote] = useState(isEditMode);

  const debouncedProductSearch = useDebounce(productSearch, 400);

  // ── Stepper ──
  const {
    currentStep,
    setCurrentStep,
    activeStep,
    completedSteps,
    validateStep,
    nextStep,
    prevStep,
    goToStep,
  } = useQuoteBuilderSteps({
    clientId,
    contactId,
    items,
    paymentMethod,
    paymentTerms,
    deliveryTime,
    shippingType,
    shippingCost,
    validUntil,
  });

  // ── AutoSave ──
  // RACE-PROOF: quando o reorder granular está em voo (drag-and-drop ou
  // "Agrupar"), o autosave global NÃO deve persistir `sort_order` — caso
  // contrário o LocalStorage (e qualquer save posterior) sobrescreveria
  // a ordem recém-gravada pelo persistItemsOrder com um snapshot intermediário.
  // O componente de Resumo liga/desliga essa flag em volta do drag.
  const [skipAutosaveSortOrder, setSkipAutosaveSortOrder] = useState(false);
  const autosaveItems = useMemo(
    () =>
      skipAutosaveSortOrder
        ? items.map(({ sort_order: _omit, ...rest }) => rest as QuoteItem)
        : items,
    [items, skipAutosaveSortOrder],
  );

  const [hasIncomingHandoff] = useState(() => {
    // Mesmos critérios dos efeitos de handoff abaixo: handoff vazio/inválido não
    // suprime o restore (senão a 1ª edição sobrescreve o rascunho em silêncio).
    const state: unknown = location.state;
    const field = (k: string): unknown =>
      typeof state === 'object' && state !== null ? Reflect.get(state, k) : undefined;
    const nonEmpty = (v: unknown) => Array.isArray(v) && v.length > 0;
    const simulationData = field('simulationData');
    const hasStateHandoff =
      (Boolean(field('fromSimulator')) &&
        typeof simulationData === 'object' &&
        simulationData !== null &&
        Boolean(Reflect.get(simulationData, 'product'))) ||
      (Boolean(field('fromCart')) && nonEmpty(field('items'))) ||
      (Boolean(field('fromCollection')) && nonEmpty(field('preloadProducts')));
    const urlClientId = searchParams.get('clientId');
    const rawUrlItems = searchParams.getAll('items[]');
    let hasUrlItems = false;
    if (rawUrlItems.length > 0) {
      try {
        hasUrlItems = parseUrlItemsParam(rawUrlItems).length > 0;
      } catch {
        hasUrlItems = false;
      }
    }
    return Boolean(
      hasStateHandoff ||
      (urlClientId && /^[0-9a-f-]{36}$/i.test(urlClientId)) ||
      hasUrlItems ||
      searchParams.get('product_id') ||
      searchParams.get('productId'),
    );
  });

  const { clearAutoSave } = useAutoSaveQuote({
    enabled: (!!clientId || items.length > 0) && !isEditMode,
    restoreEnabled: !isEditMode && !hasIncomingHandoff,
    data: {
      clientId,
      contactId,
      contactInfo,
      companyInfo,
      items: autosaveItems,
      discountType,
      discountValue,
      negotiationMarkup,
      paymentMethod,
      paymentTerms,
      deliveryTime,
      shippingType,
      shippingCost,
      freightMixMode,
      showFreightPlanToClient,
      notes,
      validUntil,
    },
    // GUARD: rascunho do localStorage e validado antes de virar estado (ver
    // validarRascunhoRestaurado em src/lib/quotes/quoteDraftRecovery.ts).
    validate: (raw) =>
      rascunhoRestauradoEValido(raw, (m) =>
        logger.warn('[QuoteBuilder] rascunho invalido recusado', m),
      ),
    onRestore: (saved) => {
      if (isEditMode) return;
      applyRestoredDraft(saved, {
        setClientId,
        setContactId,
        setCompanyInfo,
        setContactInfo,
        setItems,
        setDiscountType,
        setDiscountValue,
        setNegotiationMarkup,
        setPaymentMethod,
        setPaymentTerms,
        setDeliveryTime,
        setDeliveryMode,
        setDeliveryDate,
        setEstimatedDeliveryDays,
        setPendingShippingTypeRestore,
        setShippingCost,
        setFreightMixMode: freightPlan.setFreightMixMode,
        setShowFreightPlanToClient: freightPlan.setShowFreightPlanToClient,
        setValidUntil,
        setValidityDays,
        setNotes,
        setDraftRestoredAt,
        syncValidityDaysFromDate,
      });
    },
  });

  // ── Load existing quote ──
  useEffect(() => {
    if (!isEditMode || !quoteId) return;
    let isMounted = true;
    setLoadingQuote(true);
    fetchQuote(quoteId)
      .then((quote) => {
        if (!isMounted) return;
        if (quote) {
          applyLoadedQuote(quote, {
            setClientId,
            setContactId,
            setValidUntil,
            setValidityDays,
            setNotes,
            setQuoteNumber,
            setCurrentStatus,
            setContactInfo,
            setCompanyInfo,
            setDiscountType,
            setDiscountValue,
            setNegotiationMarkup,
            setPaymentMethod,
            setPaymentTerms,
            setShippingType,
            setShippingCost,
            setFreightMixMode,
            setShowFreightPlanToClient,
            setFreightPlanValue,
            setDeliveryMode,
            setDeliveryDate,
            setDeliveryTime,
            setEstimatedDeliveryDays,
            setItems,
            baselineUpdatedAtRef,
            quoteVersionRef,
          });
        }
        setLoadingQuote(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        logger.error('[useQuoteBuilderState] fetchQuote failed:', err);
        setLoadingQuote(false);
      });
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode, quoteId, fetchQuote]);

  // ── Abrir no primeiro passo pendente ──
  // Orçamento carregado ou rascunho restaurado abria sempre em "Cliente",
  // mesmo com tudo preenchido: exigia um clique para chegar onde falta trabalho.
  const appliedInitialStepScopeRef = useRef<string | null>(null);
  useEffect(() => {
    if (isEditMode && loadingQuote) return;
    const scope = isEditMode
      ? `quote:${quoteId ?? ''}`
      : draftRestoredAt !== undefined
        ? `draft:${draftRestoredAt}`
        : null;
    if (!scope || appliedInitialStepScopeRef.current === scope) return;
    appliedInitialStepScopeRef.current = scope;
    if (completedSteps.length === 0) return;
    const hasPersonalization = items.some((item) => (item.personalizations?.length ?? 0) > 0);
    setCurrentStep(firstPendingQuoteStep(completedSteps, { hasPersonalization }));
  }, [isEditMode, loadingQuote, quoteId, draftRestoredAt, completedSteps, items, setCurrentStep]);

  // ── Pre-fill from simulator ──
  useEffect(() => {
    const state = location.state as {
      fromSimulator?: boolean;
      simulationData?: {
        product?: { id: string; name: string; sku?: string; imageUrl?: string; price?: number };
        quantity?: number;
        personalizations?: Array<{
          technique?: { id: string; name: string };
          location?: { locationCode?: string; locationName?: string } | null;
          specs?: { colors?: number; width?: number; height?: number };
          pricing?: { setupPrice?: number; unitPrice?: number; totalPrice?: number };
        }>;
      };
    } | null;
    if (!state?.fromSimulator || !state.simulationData) return;
    const { product } = state.simulationData;
    if (!product) return;
    // TELEMETRY: handoff simulador → orçamento (persistido em frontend_telemetry
    // para auditoria em `/admin/telemetria`).
    trackQuoteHandoff('fromSimulator', {
      product_id: product.id,
      items_count: 1,
    });
    clearAutoSave();
    const built = buildSimulatorQuoteItem(state.simulationData);
    if (!built) return;
    const { item: newItem, personalizationsCount } = built;
    setItems([newItem]);
    setActiveItemIndex(0);
    if (personalizationsCount > 0) setExpandedItems(new Set([0]));
    toast.success(
      `Produto "${product.name}" importado do simulador com ${personalizationsCount} gravação(ões)`,
    );
    window.history.replaceState({}, document.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // ── Pre-fill from cart ──
  useEffect(() => {
    const state = location.state as {
      fromCart?: boolean;
      handoffSource?: 'fromBiSuggestions' | 'fromCompare';
      companyId?: string;
      companyName?: string;
      companyLocation?: string;
      items?: Array<{
        product_id: string;
        product_name: string;
        product_sku?: string;
        product_image_url?: string;
        quantity: number;
        unit_price: number;
        color_name?: string;
        color_hex?: string;
        min_quantity?: number;
      }>;
    } | null;
    if (!state?.fromCart || !state.items?.length) return;
    // BUG-CART-HANDOFF FIX: descarta autosave anterior para não sobrescrever o
    // cliente/itens vindos do carrinho quando o hook de autosave habilita.
    // TELEMETRY: registrar handoff carrinho → orçamento (persistido em
    // frontend_telemetry) para detectar regressões do autosave em PROD.
    const handoffMeta = {
      company_id: state.companyId ?? null,
      company_name: state.companyName ?? null,
      items_count: state.items.length,
    };
    if (state.handoffSource) trackQuoteHandoff(state.handoffSource, handoffMeta);
    else trackQuoteHandoff('fromCart', handoffMeta);
    clearAutoSave();
    if (state.companyId) setClientId(state.companyId);
    const cartItems = mapCartItemsToQuoteItems(state.items);
    setItems(cartItems);
    const companyLabel = state.companyName
      ? state.companyLocation
        ? `${state.companyName} – ${state.companyLocation}`
        : state.companyName
      : '';
    const originLabel =
      state.handoffSource === 'fromCompare'
        ? 'do comparador'
        : state.handoffSource === 'fromBiSuggestions'
          ? 'das sugestões'
          : 'do carrinho';
    toast.success(`${cartItems.length} item(ns) importado(s) ${originLabel}`, {
      description: companyLabel || undefined,
    });
    window.history.replaceState({}, document.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // ── Pre-fill from collection ──
  useEffect(() => {
    const state = location.state as {
      fromCollection?: string;
      preloadProducts?: Array<{
        product_id: string;
        product_name: string;
        product_sku?: string;
        product_image_url?: string | null;
        unit_price: number;
        quantity: number;
        color_name?: string | null;
        color_hex?: string | null;
        min_quantity?: number | null;
      }>;
    } | null;
    if (!state?.fromCollection || !state.preloadProducts?.length) return;
    trackQuoteHandoff('fromCollection', {
      collection_name: state.fromCollection,
      items_count: state.preloadProducts.length,
    });
    clearAutoSave();
    const collectionItems = mapCollectionProductsToQuoteItems(state.preloadProducts);
    setItems(collectionItems);
    toast.success(
      `${collectionItems.length} produto(s) importado(s) da coleção "${state.fromCollection}"`,
    );
    window.history.replaceState({}, document.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // ── Pre-fill from URL params ──
  useEffect(() => {
    if (isEditMode) return;
    // Drill-down do BI (ClientCategoryRadar) abre o builder com ?clientId=.
    // Descarta o rascunho do autosave para ele não sobrescrever o cliente vindo do BI.
    const urlClientId = searchParams.get('clientId');
    if (urlClientId && /^[0-9a-f-]{36}$/i.test(urlClientId)) {
      clearAutoSave();
      setClientId(urlClientId);
      window.history.replaceState({}, document.title, location.pathname);
    }
    if (items.length > 0) return;

    const rawItems = searchParams.getAll('items[]');
    if (rawItems.length > 0) {
      try {
        const parsedItems = parseUrlItemsParam(rawItems);
        if (parsedItems.length > 0) {
          trackQuoteHandoff('fromUrlParams', {
            items_count: parsedItems.length,
          });
          clearAutoSave();
          setItems(parsedItems);
          setActiveItemIndex(0);
          toast.success(
            `${parsedItems.length} produto${parsedItems.length > 1 ? 's' : ''} adicionado${parsedItems.length > 1 ? 's' : ''} ao orçamento`,
          );
          window.history.replaceState({}, document.title, location.pathname);
          return;
        }
      } catch {
        logger.warn('Failed to parse items[] params');
      }
    }

    const built = buildUrlParamQuoteItem(searchParams);
    if (!built) return;
    const { newItem, productId, productName, colorName } = built;
    trackQuoteHandoff('fromUrlParamsSingle', {
      product_id: productId,
      has_color: !!colorName,
      items_count: 1,
    });
    clearAutoSave();
    setItems([newItem]);
    setActiveItemIndex(0);
    if (productName) {
      toast.success(
        `Produto "${productName}" adicionado ao orçamento${colorName ? ` — ${colorName}` : ''}`,
      );
    }
    window.history.replaceState({}, document.title, location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data: products } = useQuery({
    queryKey: ['quote-products-promobrind-search', debouncedProductSearch],
    queryFn: () => loadQuoteSearchProducts(debouncedProductSearch),
    enabled: productSearchOpen,
    staleTime: 5 * 60 * 1000,
    placeholderData: (previousData) => previousData,
  });

  const filteredProducts = useMemo(() => {
    return products || [];
  }, [products]);

  // ── Calculations ──
  const realSubtotal = useMemo(
    () =>
      QuoteCalc.calculateSubtotal(
        items.map((item) => ({
          quantity: item.quantity,
          unitPrice: item.unit_price,
          personalizations: item.personalizations,
          discountAmount: item.discount_amount,
          discountPercentage: item.discount_percentage,
        })),
      ),
    [items],
  );

  const subtotal = useMemo(
    // ACH-091: com markup, soma por linha (mesma regra de calculateQuoteTotals).
    () =>
      negotiationMarkup > 0
        ? calculateMarkedSubtotal(items, negotiationMarkup)
        : QuoteCalc.applyMarkup(realSubtotal, negotiationMarkup),
    [items, realSubtotal, negotiationMarkup],
  );

  const discountAmount = useMemo(
    () => QuoteCalc.calculateDiscountAmount(subtotal, discountType, discountValue),
    [subtotal, discountType, discountValue],
  );

  const total = useMemo(() => {
    const baseTotal = QuoteCalc.round2(subtotal - discountAmount);
    const shipping = shippingType === 'fob_pre' ? QuoteCalc.round2(shippingCost) : 0;
    return QuoteCalc.round2(baseTotal + shipping);
  }, [subtotal, discountAmount, shippingCost, shippingType]);

  const {
    formatCurrency,
    calculateItemPersonalizationTotal,
    calculateItemTotal,
    realDiscountPercent,
    currentMarginPercent,
  } = useQuoteBuilderCalcs({ items, realSubtotal, subtotal, discountAmount });

  // BUG-032 FIX: Clamp amount-mode discount when markup decreases below discountValue.
  // FIX-E09: notify the user when the clamp actually fires so they're not surprised.
  useEffect(() => {
    if (discountType !== 'amount') return;
    setDiscountValue((prev) => {
      if (prev > subtotal) {
        const clamped = QuoteCalc.round2(subtotal);
        toast.warning('Desconto ajustado automaticamente', {
          description: `O desconto foi reduzido para ${formatCurrency(clamped)} pois a margem de negociação diminuiu.`,
          duration: 5000,
        });
        return clamped;
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, discountType]); // formatCurrency omitted: stable reference; toast omitted: stable

  const handleProductClick = useCallback((product: Product) => {
    setSelectedProductForColor(product);
  }, []);

  // ── Item actions ──
  const addProductWithColor = useCallback(
    (product: Product, variant: ExternalVariantStock | null) => {
      addProductWithColorInternal(product, variant);
      setSelectedProductForColor(null);
      setProductSearchOpen(false);
      setProductSearch('');
    },
    [addProductWithColorInternal],
  );

  const confirmAllStalePrices = useCallback(() => {
    const ts = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) => {
        // BUG-STALE-CONFIRM FIX: skip only when confirmed AND confirmation postdates
        // the last price update. If price was updated AFTER confirmation, the confirmation
        // is stale and the warning must re-appear.
        if (
          item.price_confirmed_at &&
          (!item.price_updated_at || item.price_confirmed_at >= item.price_updated_at)
        )
          return item;
        const f = getPriceFreshness(item.price_updated_at, item.price_freshness_threshold_days);
        return f.shouldWarn ? { ...item, price_confirmed_at: ts } : item;
      }),
    );
  }, [setItems]);

  // ── Validation ──
  const validationErrors = useMemo(
    () =>
      validateQuoteForm({
        clientId,
        contactId,
        paymentMethod,
        paymentTerms,
        deliveryTime,
        shippingType,
        shippingCost,
        itemsCount: items.length,
      }),
    [
      clientId,
      contactId,
      paymentMethod,
      paymentTerms,
      deliveryTime,
      shippingType,
      shippingCost,
      items,
    ],
  );

  const isFormValid = validationErrors.length === 0;
  const isDraftValid = !!clientId;

  // P0 #56: duas alçadas — `maxDiscountPercent` exige aprovação do gestor,
  // `myBlockingThreshold` bloqueia mesmo com aprovação.
  const isDiscountExceeded = exceedsThreshold(realDiscountPercent, maxDiscountPercent);
  const isDiscountBeyondApproval = exceedsThreshold(realDiscountPercent, myBlockingThreshold);

  // ── Save ──
  const handleSaveQuote = useCallback(
    async (status: 'draft' | 'pending_approval' | 'pending' = 'draft', sellerNotes?: string) => {
      if (isSavingRef.current) {
        toast.error('Salvamento em andamento. Aguarde.');
        return;
      }
      isSavingRef.current = true;
      try {
        // E575: sublimação só em peça branca (vale para rascunho e envio; nada é persistido).
        const sublimacaoInvalida = findSublimacaoEmPecaColorida(items);
        if (sublimacaoInvalida.length > 0) {
          toast.error(mensagemSublimacaoComNomes(sublimacaoInvalida.map((i) => i.product_name || i.product_sku || i.product_id)), {
            id: TOAST_ID_SUBLIMACAO_EM_PECA_COLORIDA,
          });
          return;
        }
        if (
          blockIfDiscountBeyondApproval({
            status,
            isDiscountBeyondApproval,
            realDiscountPercent,
            myBlockingThreshold,
          })
        ) {
          return;
        }

        if (status === 'draft') {
          if (!isDraftValid) {
            toast.error('Selecione uma empresa para salvar o rascunho.');
            return;
          }
        } else if (!isFormValid) {
          const missing = validationErrors.map((e) => QUOTE_FIELD_LABELS[e] || e).join(', ');
          toast.error(`Preencha os campos obrigatórios: ${missing}`);
          return;
        }

        // MOQ: o fornecedor não produz abaixo do mínimo — bloquear o envio (não o rascunho).
        if (status !== 'draft') {
          const belowMin = findItemsBelowMinQuantity(items);
          if (belowMin.length > 0) {
            toast.error(
              `Quantidade mínima do fornecedor não atendida: ${formatMinQuantityViolations(belowMin)}`,
            );
            return;
          }
        }

        // BUG-Q FIX: require validUntil for non-draft saves (empty was silently ignored)
        // BUG-015 FIX: Block sending with past validity date
        // FIX-C04: T23:59:59 local — new Date('yyyy-MM-dd') é midnight UTC (21h BRT do dia anterior) e bloqueava o envio no próprio dia.
        if (status !== 'draft') {
          if (!validUntil) {
            toast.error('Informe a data de validade da proposta antes de finalizar.');
            return;
          }
          if (new Date(`${validUntil}T23:59:59`) < new Date()) {
            toast.error(
              'A data de validade da proposta está no passado. Atualize a validade antes de enviar.',
            );
            return;
          }
        }

        // BUG-008 FIX: Validate status transition before hitting DB.
        // Etapa 100 (ACH-087): o bypass local de pending -> pending_approval
        // existia porque esse par faltava no mapa. O par entrou em
        // QUOTE_VALID_TRANSITIONS (SSOT) e o bypass saiu: so o mapa decide.
        if (
          isEditMode &&
          quoteId &&
          currentStatus &&
          currentStatus !== status &&
          !isValidQuoteTransition(currentStatus as QuoteStatus, status as QuoteStatus)
        ) {
          toast.error(
            `Não é possível alterar o status de "${getQuoteStatusLabel(currentStatus)}" para "${getQuoteStatusLabel(status)}".`,
          );
          return;
        }

        // Bloqueio de fechamento: preços defasados precisam de confirmação
        if (status !== 'draft' && blockIfStalePricesUnconfirmed(items)) {
          return;
        }

        const effectiveStatus = status === 'pending_approval' ? 'pending_approval' : status;

        const quoteData: Partial<Quote> = {
          client_id: clientId || undefined,
          contact_id: contactId || undefined,
          client_name: contactInfo?.name || undefined,
          client_company: companyInfo?.name || undefined,
          client_cnpj: companyInfo?.cnpj || undefined,
          client_email: contactInfo?.email || undefined,
          client_phone: contactInfo?.phone || undefined,
          status: effectiveStatus,
          discount_percent: discountType === 'percent' ? discountValue : 0,
          discount_amount: discountType === 'amount' ? discountAmount : 0,
          negotiation_markup_percent: Math.min(50, Math.max(0, negotiationMarkup || 0)),
          notes: notes || undefined,
          valid_until: validUntil || undefined,
          payment_method: paymentMethod || undefined,
          payment_terms: paymentTerms || undefined,
          delivery_time: deliveryTime || undefined,
          estimated_delivery_days: estimatedDeliveryDays ?? null,
          shipping_type: shippingType || undefined,
          shipping_cost: shippingType === 'fob_pre' ? shippingCost || 0 : 0,
          freight_plan: freightPlanValue ? toStoredFreightPlan(freightPlanValue) : null,
          freight_mix_mode: freightMixMode,
          show_freight_plan_to_client: showFreightPlanToClient,
        };
        let result;
        if (isEditMode && quoteId) {
          // Detecção de concorrência via updated_at baseline
          if (baselineUpdatedAtRef.current) {
            // BUG-CONFLICT-CHECK-SILENT-FAIL FIX: previously { error } was not destructured.
            // A network failure or RLS denial returned { data: null, error } silently,
            // disabling concurrency protection for this save without any log trace.
            const { data: remoteQuote, error: conflictCheckErr } = await supabase
              .from('quotes') // rls-allow: SELECT por id (conflict check); RLS valida ownership
              .select('updated_at')
              .eq('id', quoteId)
              .single();
            if (conflictCheckErr)
              logger.warn(
                'Conflict check query failed, proceeding without check:',
                conflictCheckErr,
              );

            const remoteTs = remoteQuote?.updated_at;
            if (remoteTs && new Date(remoteTs) > new Date(baselineUpdatedAtRef.current)) {
              const label = new Date(remoteTs).toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'America/Sao_Paulo',
              });
              pendingSaveStatusRef.current = status;
              pendingSellerNotesRef.current = sellerNotes;
              setConflictInfo({ modifiedAt: remoteTs, label });
              return;
            }
          }
          // QBP-08 FIX: passar versão ao atualizar para ativar lock server-side
          result = await updateQuote(
            quoteId,
            quoteData,
            items,
            quoteVersionRef.current ?? undefined,
            status === 'pending_approval' ? sellerNotes : undefined,
          );
        } else {
          result = await createQuote(
            quoteData,
            items,
            status === 'pending_approval' ? sellerNotes : undefined,
          );
        }

        if (result?.id) {
          clearAutoSave();
          navigate(`/orcamentos/${result.id}`);
        }

        // Atualizar versão após save bem-sucedido
        const newVersion = result?.version;
        if (newVersion !== null && newVersion !== undefined) quoteVersionRef.current = newVersion;

        return result?.updated_at ?? undefined;
      } catch (error) {
        // BUG-SAVE-CATCH FIX: handleSaveQuote previously had no catch block — any
        // network error, RLS denial or DB error from createQuote/updateQuote would
        // propagate uncaught, crashing the component with no user feedback.
        logger.error('Erro ao salvar orçamento:', error);
        toast.error('Erro ao salvar orçamento. Tente novamente.', {
          description: sanitizeError(error),
        });
      } finally {
        isSavingRef.current = false;
      }
    },
    [
      isDraftValid,
      isFormValid,
      validationErrors,
      estimatedDeliveryDays,
      clientId,
      contactId,
      contactInfo,
      companyInfo,
      discountType,
      discountValue,
      discountAmount,
      negotiationMarkup,
      notes,
      validUntil,
      paymentMethod,
      paymentTerms,
      deliveryTime,
      shippingType,
      shippingCost,
      freightMixMode,
      showFreightPlanToClient,
      freightPlanValue,
      isEditMode,
      quoteId,
      currentStatus,
      items,
      isDiscountBeyondApproval,
      myBlockingThreshold,
      realDiscountPercent,
      navigate,
      updateQuote,
      createQuote,
      clearAutoSave,
    ],
  );

  const isBuilderBootstrapping = loadingQuote;

  /**
   * Limpa todos os campos do orçamento em construção (empresa, contato,
   * itens, condições de pagamento/entrega, frete, desconto, markup, notas)
   * e descarta o autosave local. Em modo edição, navega para `/orcamentos/novo`
   * para garantir que o orçamento persistido NÃO seja sobrescrito.
   */
  const resetQuote = useCallback(() => {
    if (isEditMode) {
      navigate('/orcamentos/novo');
      return;
    }
    clearAutoSave();
    setClientId('');
    setContactId('');
    setCompanyInfo(null);
    setContactInfo(null);
    setItems([]);
    setNotes('');
    setPaymentMethod('');
    setPaymentTerms('');
    setDeliveryTime('');
    setDeliveryMode('prazo');
    setDeliveryDate(undefined);
    setShippingType('');
    setShippingCost(0);
    resetFreightPlanOptions();
    setFreightPlanValue(null);
    setDiscountType('percent');
    setDiscountValue(0);
    setNegotiationMarkup(0);
    setValidityDays(String(maxValidityDays));
    setValidUntil(defaultQuoteValidUntil(new Date(), maxValidityDays));
    setActiveItemIndex(0);
    setExpandedItems(new Set());
    setProductSearch('');
    setProductSearchOpen(false);
    setSelectedProductForColor(null);
    setCurrentStep('client');
    setConflictInfo(null);
  }, [
    isEditMode,
    navigate,
    clearAutoSave,
    setValidUntil,
    setContactId,
    setCompanyInfo,
    setContactInfo,
    setItems,
    setExpandedItems,
    setActiveItemIndex,
    setCurrentStep,
    resetFreightPlanOptions,
    maxValidityDays,
  ]);

  return {
    draftRestoredAt,
    resetQuote,
    navigate,
    quoteId,
    isEditMode,
    loadingQuote: isBuilderBootstrapping,
    currentStep,
    setCurrentStep,
    user,
    clientId,
    setClientId,
    contactId,
    setContactId,
    companyInfo,
    setCompanyInfo,
    contactInfo,
    setContactInfo,
    validityDays,
    setValidityDays,
    maxValidityDays,
    validUntil,
    setValidUntil,
    discountType,
    setDiscountType,
    discountValue,
    setDiscountValue,
    negotiationMarkup,
    setNegotiationMarkup,
    notes,
    setNotes,
    items,
    setItems,
    skipAutosaveSortOrder,
    setSkipAutosaveSortOrder,

    quoteNumber,
    currentStatus,
    paymentMethod,
    setPaymentMethod,
    paymentTerms,
    setPaymentTerms,
    deliveryTime,
    setDeliveryTime,
    deliveryMode,
    handleDeliveryModeChange,
    estimatedDeliveryDays,
    setEstimatedDeliveryDays,
    deliveryDate,
    handleDeliveryDateChange,
    shippingType,
    setShippingType: handleShippingTypeChange,
    shippingCost,
    setShippingCost,
    freightPlanValue,
    setFreightPlanValue,
    ...freightPlan,
    productSearchOpen,
    setProductSearchOpen,
    productSearch,
    setProductSearch,
    selectedProductForColor,
    setSelectedProductForColor,
    expandedItems,
    setExpandedItems,
    activeItemIndex,
    setActiveItemIndex,
    completedSteps,
    activeStep,
    filteredProducts,
    subtotal,
    realSubtotal,
    discountAmount,
    total,
    realDiscountPercent,
    currentMarginPercent,
    validationErrors,
    isFormValid,
    isDraftValid,
    quotesLoading,
    maxDiscountPercent,
    maxApprovalPercent: myBlockingThreshold,
    isDiscountExceeded,
    isDiscountBeyondApproval,
    validateStep,
    nextStep,
    prevStep,
    goToStep,
    formatCurrency,
    calculateItemPersonalizationTotal,
    calculateItemTotal,
    toggleExpanded,
    handlePersonalizationsChange,
    handleMockupUrlsChange,
    handleProductClick,
    addProductWithColor,
    updateItemQuantity,
    updateItemPrice,
    removeItem,
    confirmItemPrice,
    confirmAllStalePrices,
    handleSaveQuote,
    conflictInfo,
    dismissConflict: () => setConflictInfo(null),
    overwriteAndSave: async (status?: 'draft' | 'pending_approval' | 'pending') => {
      const effectiveStatus = status ?? pendingSaveStatusRef.current;
      const sellerNotes =
        effectiveStatus === 'pending_approval' ? pendingSellerNotesRef.current : undefined;
      setConflictInfo(null);
      const previousBaseline = baselineUpdatedAtRef.current;
      const previousVersion = quoteVersionRef.current;
      try {
        if (!quoteId) throw new Error('Orçamento ausente para sobrescrita');
        // Uma sobrescrita explícita ainda usa CAS. Primeiro adota o snapshot remoto
        // mais recente; qualquer nova corrida entre esta leitura e a RPC será
        // rejeitada pelo _expected_version no banco.
        const { data: remote, error: refreshError } = await supabase
          .from('quotes') // rls-allow: CAS refresh — query filtrada por id; RLS enforces seller scope
          .select('updated_at,version')
          .eq('id', quoteId)
          .single();
        if (refreshError || !remote) {
          throw refreshError ?? new Error('Orçamento não encontrado para sobrescrita');
        }
        baselineUpdatedAtRef.current = remote.updated_at;
        quoteVersionRef.current = remote.version;
        const savedUpdatedAt = await handleSaveQuote(effectiveStatus, sellerNotes);
        if (!savedUpdatedAt) {
          baselineUpdatedAtRef.current = previousBaseline;
          quoteVersionRef.current = previousVersion;
          return;
        }
        baselineUpdatedAtRef.current = savedUpdatedAt;
      } catch (err) {
        baselineUpdatedAtRef.current = previousBaseline;
        quoteVersionRef.current = previousVersion;
        throw err;
      }
    },
  };
}
