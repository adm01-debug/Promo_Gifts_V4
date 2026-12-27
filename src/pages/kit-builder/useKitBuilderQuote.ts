/**
 * useKitBuilderQuote — Lógica de criação de orçamento a partir do kit
 */

import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { extractMockupStoragePath } from '@/lib/mockup-storage';
import {
  calculateTotalKitPrice,
  getKitItemLineId,
  type KitItem,
  type KitItemPersonalization,
  type KitState,
} from '@/lib/kit-builder';
import { KIT_UNPRICED_PERSONALIZATION_MESSAGE } from '@/lib/kit-builder/pricing-availability';
import { roundMoney } from '@/lib/kit-builder/money';
import { resolveKitQuoteDiscount } from '@/lib/kit-builder/quantity-discount-quote';
import type { Json } from '@/integrations/supabase/types';
import { newRequestId } from '@/lib/telemetry/requestId';
import { validateKitStockForQuote } from '@/hooks/kit-builder/useKitStockValidation';
import { validateKitPricesForQuote } from '@/hooks/kit-builder/useKitPriceValidation';
import { validateKitMinQuantityForQuote } from '@/hooks/kit-builder/useKitMinQuantityValidation';
import { validateKitFitsForQuote } from '@/hooks/kit-builder/useKitFitsValidation';
import {
  clearRetryReceipt,
  fingerprintKey,
  writeRetryReceipt,
  type RetryableQuoteOperation,
} from './useKitBuilderQuote.retry';

export interface KitQuoteClient {
  client_cnpj?: string;
  client_company?: string;
  client_email?: string;
  client_id?: string;
  client_name?: string;
  client_phone?: string;
}

class KitQuoteValidationError extends Error {}

function readRetryReceipt(fingerprint: string): RetryableQuoteOperation | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(fingerprint);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<RetryableQuoteOperation>;
    if (
      value.fingerprint === fingerprint &&
      typeof value.id === 'string' &&
      typeof value.kitGroupId === 'string' &&
      (value.sourceKitId === null || typeof value.sourceKitId === 'string')
    ) {
      return {
        id: value.id,
        fingerprint,
        kitGroupId: value.kitGroupId,
        sourceKitId: value.sourceKitId,
      };
    }
  } catch {
    // Storage can be disabled by the browser. In-memory retry remains safe.
  }
  return null;
}

function toPersonalizationPayload(
  personalization: KitItemPersonalization,
  quantity: number,
): Record<string, Json> {
  const width = personalization.width ?? null;
  const height = personalization.height ?? null;
  const unitCost = personalization.estimatedPrice;
  if (typeof unitCost !== 'number' || !Number.isFinite(unitCost) || unitCost <= 0) {
    throw new Error('Preço de personalização indisponível para criação do orçamento');
  }
  const productionNotes = [
    personalization.position ? `Posição: ${personalization.position}` : null,
    personalization.artworkColors?.length
      ? `Paleta da arte: ${personalization.artworkColors.join(', ')}`
      : null,
  ].filter((note): note is string => Boolean(note));
  return {
    technique_id: personalization.techniqueId ?? null,
    technique_name: personalization.techniqueName ?? null,
    location_code: personalization.positionCode ?? null,
    location_name: personalization.positionName ?? personalization.position ?? null,
    personalized_quantity: quantity,
    colors_count: personalization.colors ?? 1,
    positions_count: 1,
    area_cm2: width !== null && height !== null ? width * height : null,
    width_cm: width,
    height_cm: height,
    setup_cost: personalization.setupCost ?? 0,
    unit_cost: unitCost,
    total_cost:
      personalization.pricedQuantity === quantity &&
      typeof personalization.totalPrice === 'number' &&
      Number.isFinite(personalization.totalPrice)
        ? personalization.totalPrice
        : unitCost * quantity,
    artwork_url: personalization.artworkUrl ?? null,
    artwork_colors: personalization.artworkColors ?? [],
    // The canonical personalization writer persists `notes`, but has no
    // dedicated palette column. Keep the exact chosen colors in its supported
    // production field instead of silently discarding them.
    notes: productionNotes.length > 0 ? productionNotes.join(' · ') : null,
  };
}

function itemPersonalizationCost(
  personalization: KitItemPersonalization | undefined,
  item: KitItem,
  kitQuantity: number,
): number {
  if (!personalization?.enabled) return 0;
  if (
    typeof personalization.estimatedPrice !== 'number' ||
    !Number.isFinite(personalization.estimatedPrice) ||
    personalization.estimatedPrice < 0
  ) {
    throw new Error('Preço de personalização indisponível para criação do orçamento');
  }
  const quantity = item.quantity * kitQuantity;
  // Centavos por linha, como `fn_kit_quote_assert_server_price` soma o total.
  return roundMoney(
    personalization.pricedQuantity === quantity && Number.isFinite(personalization.totalPrice)
      ? (personalization.totalPrice ?? 0)
      : personalization.estimatedPrice * quantity,
  );
}

/** O orçamento guarda o arquivo do mockup: o endereço assinado vence em 7 dias. */
function artworkRefs(config: { artworkUrl?: string; generatedMockupUrl?: string }): string[] {
  const mockup = config.generatedMockupUrl;
  return [config.artworkUrl, extractMockupStoragePath(mockup) ?? mockup].filter(
    (ref): ref is string => Boolean(ref),
  );
}

/** Comentário do orçamento: só a equipe vê, e não entra na proposta. */
async function copyInternalNote(quoteId: string, userId: string, note: string) {
  // Nunca lança: o orçamento já existe, e repetir a criação o duplicaria.
  try {
    const { error } = await supabase.from('quote_comments').insert({
      quote_id: quoteId,
      user_id: userId,
      content: `Observação interna do kit: ${note}`,
    });
    if (error) throw error;
  } catch (error) {
    logger.warn('[Kit Quote] Internal note was not copied:', error);
    toast.warning(
      'O orçamento foi criado, mas a observação interna não foi copiada para os comentários. Ela continua salva no kit.',
    );
  }
}

export function useKitBuilderQuote() {
  const { user, isSupervisorOrAbove } = useAuth();
  const navigate = useNavigate();
  const [isCreatingQuote, setIsCreatingQuote] = useState(false);
  // State changes are asynchronous. This ref closes the interval between a
  // double click and React rendering `isCreatingQuote=true`.
  const createInFlightRef = useRef(false);
  const retryableRequestRef = useRef<RetryableQuoteOperation | null>(null);

  const handleAddToQuote = async (
    kitState: KitState,
    kitQuantity: number,
    client: KitQuoteClient = {},
    sourceKitId?: string,
  ) => {
    if (!user) {
      toast.error('Você precisa estar logado para criar um orçamento.');
      return;
    }

    if (!kitState.isValid) return;
    if (createInFlightRef.current) {
      toast.info('A criação do orçamento já está em andamento.');
      return;
    }

    createInFlightRef.current = true;
    setIsCreatingQuote(true);
    try {
      const kitLabel = kitState.name || 'Kit sem nome';
      const kitMetadataNote = kitState.identity?.tag
        ? `[${kitState.identity.tag}] ${kitLabel}`
        : kitLabel;
      // Recado da equipe: nunca vai em `notes`, que sai na proposta do cliente.
      const internalNote = kitState.notes?.trim();

      const boxRef = kitState.box;
      const itemsRef = kitState.items;
      const personRef = kitState.personalization;
      const pricing = calculateTotalKitPrice(boxRef, itemsRef, personRef, kitQuantity);
      if (!pricing.personalizationPriced) {
        throw new KitQuoteValidationError(KIT_UNPRICED_PERSONALIZATION_MESSAGE);
      }
      const discount = await resolveKitQuoteDiscount({
        kitType: kitState.kitType,
        kitQuantity,
        subtotal: pricing.subtotal,
        userId: user.id,
        unlimited: isSupervisorOrAbove,
      }).catch((error: unknown) => {
        logger.error('[Kit Quote] Quantity discount unavailable:', error);
        throw new KitQuoteValidationError(
          'Não foi possível conferir o desconto por quantidade. Nenhum orçamento foi criado.',
        );
      });
      const quotePayload = {
        seller_id: user.id,
        status: 'draft',
        // Empty string lets the `set_quote_number` BEFORE INSERT trigger generate it.
        quote_number: '',
        client_id: client.client_id || null,
        client_name: client.client_name?.trim() || '',
        client_company: client.client_company?.trim() || null,
        client_email: client.client_email?.trim() || null,
        client_phone: client.client_phone?.trim() || null,
        client_cnpj: client.client_cnpj?.trim() || null,
        subtotal: pricing.subtotal,
        discount_percent: discount?.percent ?? 0,
        discount_amount: discount?.amount ?? 0,
        total: discount?.total ?? pricing.total,
        negotiation_markup_percent: 0,
        notes: `Kit: ${kitMetadataNote}`,
        tags: {
          source: 'kit-builder',
          kit_name: kitLabel,
          kit_quantity: kitQuantity,
          kit_type: kitState.kitType,
          kit_identity_tag: kitState.identity?.tag ?? null,
          source_custom_kit_id: sourceKitId ?? null,
          ...(discount ? { kit_tier_discount_percent: discount.tierPercent } : {}),
        },
      };

      // Build the semantic payload before allocating an operation id. A random
      // kit_group_id used to be included in this fingerprint, so a retry after
      // a lost response was incorrectly treated as a new quote.
      const quoteItems: Array<Record<string, Json | undefined>> = [];

      // Add box if present
      if (boxRef) {
        const boxQty = kitQuantity;
        quoteItems.push({
          product_name: boxRef.name,
          product_sku: boxRef.sku || null,
          product_image_url: boxRef.imageUrl || null,
          product_id: boxRef.id,
          quantity: boxQty,
          unit_price: boxRef.price,
          subtotal: roundMoney(boxRef.price * boxQty),
          sort_order: 0,
          notes: 'Caixa/embalagem do kit',
          color_name: null,
          color_hex: null,
          kit_name: kitLabel,
          artwork_urls: personRef.box.enabled ? artworkRefs(personRef.box) : [],
          personalization_cost: personRef.box.enabled
            ? (() => {
                if (
                  typeof personRef.box.estimatedPrice !== 'number' ||
                  !Number.isFinite(personRef.box.estimatedPrice) ||
                  personRef.box.estimatedPrice < 0
                ) {
                  throw new Error(
                    'Preço de personalização da caixa indisponível para criação do orçamento',
                  );
                }
                return roundMoney(
                  personRef.box.pricedQuantity === kitQuantity &&
                    Number.isFinite(personRef.box.totalPrice)
                    ? (personRef.box.totalPrice ?? 0)
                    : personRef.box.estimatedPrice * kitQuantity,
                );
              })()
            : 0,
          personalizations: personRef.box.enabled
            ? [toPersonalizationPayload(personRef.box, kitQuantity)]
            : [],
        });
      }

      itemsRef.forEach((item: KitItem, index: number) => {
        const itemQty = item.quantity * kitQuantity;
        quoteItems.push({
          product_name: item.name,
          product_sku: item.sku || null,
          product_image_url: item.imageUrl || null,
          product_id: item.id,
          quantity: itemQty,
          unit_price: item.price,
          subtotal: roundMoney(item.price * itemQty),
          sort_order: index + 1,
          notes: item.isOptional ? 'Item opcional' : null,
          color_name: item.selectedColor?.name || null,
          color_hex: item.selectedColor?.hex || null,
          kit_name: kitLabel,
          size_code: item.selectedSize || null,
          product_variant_id: item.selectedVariantId || null,
          artwork_urls: (() => {
            const configured = personRef.items[getKitItemLineId(item)] ?? personRef.items[item.id];
            if (!configured?.enabled) return [];
            return artworkRefs(configured);
          })(),
          personalization_cost: itemPersonalizationCost(
            personRef.items[getKitItemLineId(item)] ?? personRef.items[item.id],
            item,
            kitQuantity,
          ),
          personalizations: (personRef.items[getKitItemLineId(item)] ?? personRef.items[item.id])
            ?.enabled
            ? [
                toPersonalizationPayload(
                  personRef.items[getKitItemLineId(item)] ?? personRef.items[item.id],
                  item.quantity * kitQuantity,
                ),
              ]
            : [],
        });
      });

      if (quoteItems.length === 0) throw new Error('Kit sem itens para orçar');

      // Retain the same idempotency key only for an exact retry after a
      // transport error. Editing the kit creates a new semantic operation.
      // Autosave may assign an id between a timed-out call and its retry.
      // Ignore that late metadata for identity; freeze the original value
      // in the RPC payload so the server sees the same operation.
      const semanticFingerprint = fingerprintKey(
        JSON.stringify({
          quote: {
            ...quotePayload,
            tags: { ...quotePayload.tags, source_custom_kit_id: null },
          },
          items: quoteItems,
        }),
      );
      // Saved kits get independent receipt slots even when their commercial
      // lines happen to be identical. An unsaved slot remains discoverable
      // after autosave assigns the first source id.
      const unsavedFingerprint = fingerprintKey(`${semanticFingerprint}:unsaved`);
      const fingerprint = sourceKitId
        ? fingerprintKey(`${semanticFingerprint}:kit:${sourceKitId}`)
        : unsavedFingerprint;
      const receiptCandidate =
        retryableRequestRef.current?.fingerprint === fingerprint ||
        (sourceKitId && retryableRequestRef.current?.fingerprint === unsavedFingerprint)
          ? retryableRequestRef.current
          : (readRetryReceipt(fingerprint) ??
            (sourceKitId ? readRetryReceipt(unsavedFingerprint) : null));
      // A real source-kit change is a new operation. Only an initially absent
      // id may later become populated by autosave without changing identity.
      const recoverableOperation =
        receiptCandidate &&
        (receiptCandidate.sourceKitId === (sourceKitId ?? null) ||
          (receiptCandidate.sourceKitId === null &&
            receiptCandidate.fingerprint === unsavedFingerprint))
          ? receiptCandidate
          : null;

      // A browser receipt proves only that a request was sent. It does not
      // prove that PostgreSQL committed it. Skip a fresh stock check only when
      // the authenticated, RLS-protected server ledger confirms the request.
      let serverConfirmedCommit = false;
      if (recoverableOperation) {
        try {
          const { data: receipt, error: receiptError } = await supabase
            .from('kit_quote_requests')
            .select('quote_id')
            .eq('request_id', recoverableOperation.id)
            .maybeSingle();
          serverConfirmedCommit = !receiptError && Boolean(receipt?.quote_id);
        } catch {
          serverConfirmedCommit = false;
        }
      }

      if (!serverConfirmedCommit) {
        const livePrices = await validateKitPricesForQuote(kitState.box, kitState.items);
        if (livePrices.status === 'changed') {
          throw new KitQuoteValidationError(
            `O preço de ${livePrices.productNames.join(', ')} mudou desde a montagem. Atualize o catálogo e confira o novo valor antes de criar o orçamento.`,
          );
        }
        if (livePrices.status === 'unavailable') {
          throw new KitQuoteValidationError(
            'Não foi possível confirmar os preços atuais do catálogo. Nenhum orçamento foi criado.',
          );
        }

        const liveMinQty = await validateKitMinQuantityForQuote(kitState.items, kitQuantity);
        if (liveMinQty.status === 'unavailable') {
          throw new KitQuoteValidationError(
            'Não foi possível confirmar a quantidade mínima dos itens. Nenhum orçamento foi criado.',
          );
        }
        if (liveMinQty.status === 'violations') {
          const names = liveMinQty.violations
            .map((v) => `${v.itemName} (mín. ${v.effectiveMin}, pedido ${v.required})`)
            .join('; ');
          throw new KitQuoteValidationError(
            `Quantidade abaixo do mínimo em ${liveMinQty.violations.length} item(ns): ${names}. Ajuste as quantidades antes de criar o orçamento.`,
          );
        }

        const liveStock = await validateKitStockForQuote(kitState.items, kitState.box, kitQuantity);
        if (liveStock.status === 'unknown') {
          throw new KitQuoteValidationError(
            'Não foi possível confirmar o estoque agora. Nenhum orçamento foi criado.',
          );
        }
        if (liveStock.status === 'unavailable') {
          throw new KitQuoteValidationError(
            `Estoque insuficiente em ${liveStock.alerts.length} item(ns). Revise o kit antes de continuar.`,
          );
        }

        const liveFits = await validateKitFitsForQuote(kitState.box, kitState.items);
        if (liveFits.status === 'violations') {
          const names = liveFits.violations.map((v) => v.itemName).join(', ');
          throw new KitQuoteValidationError(
            `${liveFits.violations.length} item(ns) não cabem na embalagem selecionada: ${names}. Revise o kit antes de continuar.`,
          );
        }
      }

      const operation = recoverableOperation ?? {
        id: newRequestId(),
        fingerprint,
        kitGroupId: newRequestId(),
        sourceKitId: sourceKitId ?? null,
      };
      retryableRequestRef.current = operation;
      writeRetryReceipt(operation);

      const requestItems = quoteItems.map((item) => ({
        ...item,
        kit_group_id: operation.kitGroupId,
      }));
      const requestQuote = {
        ...quotePayload,
        tags: { ...quotePayload.tags, source_custom_kit_id: operation.sourceKitId },
      };

      // This RPC wraps the existing transactional writer and records the
      // request id. It makes a timeout/retry return the original quote rather
      // than creating a second commercial document.
      const { data, error: quoteError } = await supabase.rpc('create_kit_quote_transactional', {
        _request_id: operation.id,
        _quote: requestQuote as unknown as Json,
        _items: requestItems as unknown as Json,
      });
      const quote = data;

      if (quoteError) {
        // O servidor recusa (SQLSTATE 23514) quando algum preço enviado não
        // confere com o catálogo; a mensagem já diz qual item mudou, então ela
        // vai para o vendedor em vez do texto genérico.
        // KM2-099 é a revalidação física do kit: a mensagem diz o que o banco recusou.
        if (quoteError.code === '23514' || quoteError.message?.includes('KM2-099')) {
          throw new KitQuoteValidationError(quoteError.message);
        }
        throw quoteError;
      }
      if (!quote?.id) throw new Error('A criação transacional não retornou o orçamento');

      retryableRequestRef.current = null;
      clearRetryReceipt(operation.fingerprint);
      if (internalNote) await copyInternalNote(quote.id, user.id, internalNote);
      toast.success(`Orçamento criado com sucesso!`);
      // O payload grava cliente vazio quando nenhum cliente foi escolhido (a
      // lista e o PDF já tratam o vazio). Sem este aviso no momento do
      // salvamento, o vendedor só descobre depois, na lista.
      if (!client.client_name?.trim() && !client.client_id) {
        toast.warning(
          'Orçamento salvo sem cliente definido. Edite o orçamento para associar um cliente.',
        );
      }
      navigate(`/orcamentos/${quote.id}`);
    } catch (err) {
      logger.error('[Kit Quote] Error creating quote:', err);
      toast.error(
        err instanceof KitQuoteValidationError
          ? err.message
          : 'Erro ao criar orçamento. Tente novamente.',
      );
    } finally {
      createInFlightRef.current = false;
      setIsCreatingQuote(false);
    }
  };

  return { handleAddToQuote, isCreatingQuote };
}
