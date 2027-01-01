import { dbInvoke } from '@/lib/db/postgrest';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import type { Json } from '@/integrations/supabase/types';
import {
  type Quote,
  type QuoteItem,
  type PersonalizationTechnique,
} from '@/hooks/quotes/quoteTypes';
import {
  calculateQuoteTotals,
  buildInsertPayload,
  buildUpdatePayload,
  buildItemsInsertPayload,
  filterPersistableQuoteItems,
  buildPersonalizationsInsertPayload,
  round2,
} from '@/hooks/quotes/quoteHelpers';
import { insertItemsWithPersonalizations } from '@/services/quote-items-insert';
import { sanitizeMessage } from '@/lib/security/sanitize-message';
import { QUOTE_STATUS_CONFIG, isValidQuoteTransition } from '@/lib/quote-status-config';
import { type QuoteStatus } from '@/types/quote';
import { logInvalidStatusTransition } from '@/lib/telemetry/quoteStatusTelemetry';
import { QuoteStatusTransitionError } from '@/lib/quotes/status-transition';
import { sanitizeQuoteStatus } from './quoteService.status';
import {
  buildSupplierCostTiers,
  selectSupplierCostTier,
  type SupplierCostTier,
  type SupplierTierSource,
} from '@/lib/pricing/supplierCostTier';
import { assertQuoteStatusWritableInGifts } from '@/lib/quotes/champions-ownership';
import { sendTransactionalEmail, type EmailEventType } from '@/hooks/common/useTransactionalEmail';
import { logger } from '@/lib/logger';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';
const log = createClientLogger('quotes_service');

/**
 * Faixas de venda (quantidade mínima × preço unitário) de uma linha de
 * `v_variant_sale_prices_public`, no mesmo formato das faixas de custo.
 */
const buildSaleTiersFromRow = (row: Record<string, unknown>): SupplierCostTier[] => {
  const tiers: SupplierCostTier[] = [];
  for (let i = 1; i <= 5; i += 1) {
    const cost = Number(row[`sale_price_${i}`]);
    const minQty = Number(row[`min_qty_${i}`]);
    if (Number.isFinite(cost) && cost > 0 && Number.isFinite(minQty) && minQty > 0) {
      tiers.push({ minQty, cost });
    }
  }
  return tiers.sort((a, b) => a.minQty - b.minQty);
};

const EMAIL_STATUS_MAP: Partial<Record<QuoteStatus, EmailEventType>> = {
  sent: 'quote_sent',
  approved: 'quote_approved',
  rejected: 'quote_rejected',
};
export const quoteService = {
  async fetchQuotes(userId: string, scope: string) {
    let query = supabase
      // rls-allow: escopo aplicado condicionalmente abaixo (self → seller_id; admin scope=all sem filtro); RLS reforça
      .from('quotes')
      .select(
        'id,quote_number,client_id,contact_id,client_name,client_email,client_phone,client_company,seller_id,status,payment_method,subtotal,discount_percent,discount_amount,total,valid_until,payment_terms,delivery_time,shipping_type,shipping_cost,notes,internal_notes,bitrix_deal_id,bitrix_quote_id,synced_to_bitrix,synced_at,client_response,client_response_at,client_response_notes,created_at,updated_at,sent_at,discount_approval_status,discount_approved_at,freight_plan,freight_mix_mode,show_freight_plan_to_client,crm_deal_id,crm_synced_at',
      )
      .order('created_at', { ascending: false })
      .limit(500);

    // Apply seller scope logic
    if (scope === 'self') {
      query = query.eq('seller_id', userId);
    }

    const { data, error } = await query;
    if (error) throw error;
    const rows = (data ?? []) as Array<Quote & { status?: unknown }>;
    return rows.map((r) => ({ ...r, status: sanitizeQuoteStatus(r) })) as Quote[];
  },

  async fetchQuote(quoteId: string): Promise<Quote | null> {
    // Both queries depend only on quoteId — run in parallel.
    const [{ data: quoteData, error: qErr }, { data: itemsData, error: iErr }] = await Promise.all([
      supabase
        // rls-allow: lookup por id; RLS (can_access_quote) valida ownership
        .from('quotes')
        .select(
          'id,quote_number,client_id,contact_id,client_name,client_email,client_phone,client_company,seller_id,status,payment_method,subtotal,discount_percent,discount_amount,total,valid_until,payment_terms,delivery_time,shipping_type,shipping_cost,notes,internal_notes,bitrix_deal_id,bitrix_quote_id,synced_to_bitrix,synced_at,client_response,client_response_at,client_response_notes,created_at,updated_at,sent_at,version,negotiation_markup_percent,real_subtotal,real_discount_percent,discount_approval_status,discount_approved_at,freight_plan,freight_mix_mode,show_freight_plan_to_client,estimated_delivery_days,approved_at,crm_deal_id,crm_synced_at',
        )
        .eq('id', quoteId)
        .single(),
      supabase
        .from('quote_items')
        .select(
          'id,quote_id,product_id,product_variant_id,product_name,product_description,product_sku,product_image_url,has_personalization,personalization_config,personalization_cost,mockup_urls,artwork_urls,quantity,unit_price,discount_percentage,discount_amount,subtotal,color_name,color_hex,size_code,gender,kit_group_id,kit_name,bitrix_product_id,price_confirmed_at,price_updated_at,price_freshness_threshold_days,selected_packaging_id,selected_packaging_name,selected_packaging_unit_cost,notes,sort_order,created_at,updated_at',
        )
        .eq('quote_id', quoteId)
        .order('sort_order', { ascending: true }),
    ]);

    if (qErr) throw qErr;
    if (iErr) throw iErr;
    if (!quoteData) return null;

    const itemIds = (itemsData || []).map((i) => i.id);
    let allPersonalizations: Array<Record<string, unknown>> = [];
    if (itemIds.length > 0) {
      const { data: persData, error: pErr } = await supabase
        .from('quote_item_personalizations')
        .select(
          'id,quote_item_id,technique_id,technique_name,colors_count,positions_count,area_cm2,width_cm,height_cm,location_code,location_name,notes,personalized_quantity,unit_cost,setup_cost,total_cost,created_at,updated_at',
        )
        .in('quote_item_id', itemIds);
      if (pErr) throw pErr;
      allPersonalizations = persData || [];
    }

    // DB rows are a superset of QuoteItem and carry a runtime-only `personalizations`
    // array; assert to the curated QuoteItem shape.
    const items = (itemsData || []).map((item) => ({
      ...item,
      personalizations: allPersonalizations.filter((p) => p.quote_item_id === item.id),
    })) as unknown as QuoteItem[];

    // Hidratação runtime-only de categoria (não persistida em quote_items): batch
    // lookup por product_id para alimentar "Agrupar por categoria" no Resumo.
    const productIds = Array.from(
      new Set(items.map((i) => i.product_id).filter((v): v is string => !!v)),
    );
    if (productIds.length > 0) {
      try {
        const { data: prodCats } = await supabase
          .from('products')
          .select('id, category_id, category_name')
          .in('id', productIds);
        if (prodCats) {
          const catById = new Map(
            prodCats.map((p) => [
              p.id as string,
              {
                cid: (p as { category_id?: string | null }).category_id ?? null,
                cname: (p as { category_name?: string | null }).category_name ?? null,
                cost: Number((p as { cost_price?: number | null }).cost_price) || 0,
              },
            ]),
          );
          for (const it of items) {
            if (!it.product_id) continue;
            const c = catById.get(it.product_id);
            if (c) {
              it.product_category_id = c.cid;
              it.product_category_name = c.cname;
            }
            // Custo do produto também é runtime-only: vem do catálogo, não de quote_items.
            if (c && c.cost > 0) it.product_cost = c.cost;
          }
        }
      } catch (err) {
        logger.warn('[quoteService.fetchQuote] category hydration failed', err);
      }
    }

    // DD-134 (decisão do dono, 08/12/2026): a margem real usa o custo do fornecedor da
    // faixa da quantidade pedida, não o custo médio de `products`. A proporção entre as
    // faixas de venda é a mesma do custo, então o custo da faixa vem do custo da variante
    // (só o dono lê) escalado pela razão entre o preço de venda gravado no item e o preço
    // de venda da faixa. Sem faixa conhecida, o custo do catálogo continua valendo (fora
    // da faixa o preço é "a confirmar" e a margem aparece como indisponível).
    try {
      const variantIds = Array.from(
        new Set(items.map((i) => i.product_variant_id).filter((v): v is string => !!v)),
      );
      if (variantIds.length > 0) {
        const [{ data: prices }, { data: sources }] = await Promise.all([
          supabase
            .from('v_variant_sale_prices_public')
            .select(
              'variant_id,min_qty_1,sale_price_1,min_qty_2,sale_price_2,min_qty_3,sale_price_3,min_qty_4,sale_price_4,min_qty_5,sale_price_5',
            )
            .in('variant_id', variantIds),
          supabase
            .from('variant_supplier_sources')
            .select(
              'variant_id,cost_price_1,min_qty_1,cost_price_2,min_qty_2,cost_price_3,min_qty_3,cost_price_4,min_qty_4,cost_price_5,min_qty_5,is_preferred,is_active',
            )
            .in('variant_id', variantIds)
            .eq('is_active', true),
        ]);
        const saleById = new Map((prices || []).map((p) => [p.variant_id, p]));
        const costById = new Map<string, Record<string, unknown>>();
        for (const s of sources || []) {
          const key = s.variant_id;
          const current = costById.get(key);
          // Variante com mais de um fornecedor: vale o preferido.
          if (!current || (!current.is_preferred && s.is_preferred)) costById.set(key, s);
        }
        for (const it of items) {
          const vid = it.product_variant_id;
          if (!vid) continue;
          const sale = saleById.get(vid);
          const source = costById.get(vid);
          if (!sale || !source) continue;
          const saleTiers = buildSaleTiersFromRow(sale);
          const costTiers = buildSupplierCostTiers(source as SupplierTierSource);
          if (saleTiers.length === 0 || costTiers.length === 0) continue;
          const saleTier = selectSupplierCostTier(saleTiers, it.quantity);
          const costTier = selectSupplierCostTier(costTiers, it.quantity);
          if (saleTier.status !== 'found' || costTier.status !== 'found') continue;
          const itemUnitSale = Number(it.unit_price) || 0;
          if (itemUnitSale <= 0 || saleTier.tier.cost <= 0) continue;
          const unitCost = (costTier.tier.cost * itemUnitSale) / saleTier.tier.cost;
          if (Number.isFinite(unitCost) && unitCost > 0) it.product_cost = round2(unitCost);
        }
      }
    } catch (err) {
      logger.warn('[quoteService.fetchQuote] variant cost hydration failed', err);
    }

    // Hidratação runtime do SKU composto (base-código_cor) a partir de product_variants
    // quando o item tem variante (color_name) mas product_sku ainda é o base SKU
    // (itens legados gravados antes do fix de useQuoteItems.ts). Mantém PDF/tela
    // consistentes mostrando ex. "94297-7.1" em vez de "94297".
    try {
      const candidates = items.filter(
        (it) =>
          it.product_id &&
          (it.product_variant_id || it.color_name) &&
          !it.product_sku?.includes('-'),
      );
      if (candidates.length > 0) {
        const variantProductIds = Array.from(
          new Set(candidates.map((c) => c.product_id).filter((v): v is string => !!v)),
        );
        const { data: variants } = await supabase
          .from('product_variants')
          .select('id, product_id, sku, color_name, size_code')
          .in('product_id', variantProductIds)
          .eq('is_active', true);
        if (variants && variants.length > 0) {
          const norm = (s: string) => s.trim().toLowerCase();
          for (const it of candidates) {
            // Never choose an arbitrary size from a color-only map. Explicit
            // identity wins; legacy inference is allowed only when unambiguous.
            const matches = variants.filter((v) => {
              if (v.product_id !== it.product_id || !v.sku) return false;
              if (it.product_variant_id) return v.id === it.product_variant_id;
              return (
                Boolean(
                  it.color_name && v.color_name && norm(v.color_name) === norm(it.color_name),
                ) &&
                (!it.size_code || norm(v.size_code ?? '') === norm(it.size_code))
              );
            });
            const sku = matches.length === 1 ? matches[0].sku : undefined;
            if (sku) {
              it.product_sku = sku;
            } else {
              // Fallback: variante não encontrada ou ambígua — mantém o SKU base sem expor
              // o nome da cor no badge composto. Registra aviso para investigação
              // (variante removida/renomeada, color_name divergente, etc.).
              logger.warn('[quoteService.fetchQuote] variant sku not found — keeping base SKU', {
                product_id: it.product_id,
                color_name: it.color_name,
                base_sku: it.product_sku ?? null,
              });
            }
          }
        }
      }
    } catch (err) {
      logger.warn('[quoteService.fetchQuote] variant sku hydration failed', err);
    }

    return { ...quoteData, status: sanitizeQuoteStatus(quoteData), items } as Quote;
  },

  async createQuote(
    quote: Partial<Quote>,
    items: QuoteItem[],
    userId: string,
    orgId: string | null,
    approvalSellerNotes?: string,
  ): Promise<Quote> {
    const validItems = filterPersistableQuoteItems(items);
    const totals = calculateQuoteTotals(quote, validItems);
    const insertPayload = buildInsertPayload(quote, userId, orgId, totals);
    const itemsPayload = buildItemsInsertPayload(validItems, '').map((item, index) => ({
      ...item,
      product_name: item.product_name?.trim().slice(0, 255),
      unit_price: round2(item.unit_price),
      notes: item.notes?.trim().slice(0, 1000),
      personalizations: buildPersonalizationsInsertPayload(
        validItems[index]?.personalizations ?? [],
        '',
      ),
    }));

    const requiresApproval = quote.status === 'pending_approval';
    const { data: created, error } = await supabase.rpc(
      (requiresApproval
        ? 'create_quote_with_discount_approval_transactional'
        : 'create_quote_transactional') as never,
      {
        _quote: insertPayload,
        _items: itemsPayload,
        ...(requiresApproval ? { _seller_notes: approvalSellerNotes?.trim() || null } : {}),
      } as never,
    );

    if (error) {
      const message = sanitizeMessage(error, {
        fallback: 'Não foi possível criar o orçamento. Tente novamente.',
      });
      throw new Error(message);
    }

    if (!created) {
      throw new Error('Não foi possível criar o orçamento: nenhum dado retornado.');
    }

    // Auditoria estruturada — facilita investigar divergência prévia × salvo.
    // Campos: org_id, seller_id, year_yy, quote_number final e status.
    // Filtrar `quote_create_ok` por `quote_number` revela colisões (mesmo
    // número retornado para 2 inserts distintos) — gap conhecido enquanto
    // o trigger generate_quote_number não tiver advisory_lock+UNIQUE.
    try {
      const c = created as Quote;
      const yy = typeof c.quote_number === 'string' ? c.quote_number.split('/')[1] : null;
      logger.info('quote_create_ok', {
        quote_id: c.id,
        quote_number: c.quote_number,
        year_yy: yy,
        status: c.status,
        seller_id: userId,
        org_id: orgId,
        trigger_strategy: 'max_plus_one_no_lock', // SSOT: docs/QUOTE_NUMBERING.md
      });
    } catch (err) {
      log.warn('quote_numbering_telemetry_failed', { error: err instanceof Error ? err.message : String(err) }); // nunca quebra a criação
    }

    return { ...(created as Quote), items: validItems } as Quote;
  },

  /**
   * QBP-08 FIX (2026-06-22): Adicionado parâmetro `expectedVersion` para ativar
   * o optimistic lock server-side em `update_quote_transactional`.
   *
   * PROBLEMA ORIGINAL: `_expected_version` nunca era passado (sempre NULL).
   * A RPC tem lógica completa de detecção de conflito por versão, mas estava inativa.
   * O lock app-level (updated_at comparison) é suficiente para UX, mas o lock
   * server-side garante atomicidade no banco mesmo em race conditions não detectados
   * pelo app (ex: dois tabs simultâneos sem shared state).
   *
   * A versão é obrigatória em edição. Permitir NULL reabria last-write-wins e
   * anulava a garantia transacional justamente nos callers mais antigos.
   */
  async updateQuote(
    quoteId: string,
    quote: Partial<Quote>,
    items: QuoteItem[],
    expectedVersion?: number | null,
    approvalSellerNotes?: string,
  ): Promise<Quote> {
    if (!Number.isInteger(expectedVersion) || (expectedVersion ?? 0) < 1) {
      throw new Error(
        'Versão do orçamento ausente ou inválida. Recarregue antes de salvar para evitar sobrescrever alterações de outro usuário.',
      );
    }
    const validItems = filterPersistableQuoteItems(items);
    const totals = calculateQuoteTotals(quote, validItems);
    const { data: persistedRows, error: persistedRowsError } = await supabase
      .from('quote_items')
      .select('id')
      .eq('quote_id', quoteId);
    if (persistedRowsError) throw persistedRowsError;

    const retainedIds = new Set(validItems.flatMap((item) => (item.id ? [item.id] : [])));
    const removedItemIds = (persistedRows ?? [])
      .map((row) => row.id)
      .filter((id): id is string => typeof id === 'string' && !retainedIds.has(id));
    const updatePayload = {
      ...buildUpdatePayload(quote, totals),
      _removed_item_ids: removedItemIds,
    };
    const itemsPayload = buildItemsInsertPayload(validItems, quoteId, {
      includeIdentity: true,
    }).map((item, index) => ({
      ...item,
      product_name: item.product_name?.trim().slice(0, 255),
      unit_price: round2(item.unit_price),
      notes: item.notes?.trim().slice(0, 1000),
      personalizations: buildPersonalizationsInsertPayload(
        validItems[index]?.personalizations ?? [],
        validItems[index]?.id ?? '',
      ),
    }));

    const requiresApproval = quote.status === 'pending_approval';
    const { data: updated, error } = await supabase.rpc(
      (requiresApproval
        ? 'update_quote_with_discount_approval_transactional'
        : 'update_quote_transactional') as never,
      {
        _quote_id: quoteId,
        _quote_patch: updatePayload,
        _items: itemsPayload,
        // QBP-08 FIX: passar versão para ativar lock server-side
        _expected_version: expectedVersion,
        ...(requiresApproval ? { _seller_notes: approvalSellerNotes?.trim() || null } : {}),
      } as never,
    );

    if (error) {
      const message = sanitizeMessage(error, {
        fallback:
          'Não foi possível atualizar o orçamento de forma transacional. Nenhuma alteração foi salva.',
      });

      throw new Error(message);
    }

    if (!updated) {
      throw new Error(
        'Não foi possível atualizar o orçamento de forma transacional: nenhum dado retornado.',
      );
    }

    // A RPC retorna a linha pai. Reidratar as identidades das linhas filhas evita
    // que um segundo save da mesma tela trate itens recém-criados como novos —
    // especialmente quando existem duas linhas comercialmente idênticas.
    const { data: persistedIdentities, error: identityError } = await supabase
      .from('quote_items')
      .select('id, sort_order')
      .eq('quote_id', quoteId)
      .order('sort_order', { ascending: true });

    if (identityError) {
      logger.warn('[quoteService.updateQuote] item identity hydration failed', {
        quoteId,
        error: identityError,
      });
    }

    const identityByOrder = new Map(
      (persistedIdentities ?? []).map((row) => [row.sort_order, row.id] as const),
    );
    const hydratedItems = validItems.map((item, index) => ({
      ...item,
      id: identityByOrder.get(index) ?? item.id,
    }));

    return { ...(updated as Quote), items: hydratedItems } as Quote;
  },

  async insertItemsWithPersonalizations(items: QuoteItem[], quoteId: string) {
    return insertItemsWithPersonalizations(items, quoteId);
  },

  /**
   * Registra que o orçamento foi ao cliente (whatsapp | email) e leva o status para "sent".
   * O registro do envio é o fato: `registrar_envio_orcamento` grava em quote_client_sends e
   * publica orcamento.enviado@1 quando há destino ativo. O status só muda por transição
   * válida e é best-effort: o envio já aconteceu, uma transição recusada não o desfaz.
   * Devolve o id do registro do envio.
   */
  /**
   * O envio ja aconteceu quando isto e chamado: a funcao do banco pode ainda nao existir no
   * ambiente (PGRST202/42P01) ou devolver 'sem_destino_ativo' (que nao e UUID). Nao lanca por
   * isso; so registra o aviso no console. Devolve o evento_id quando a resposta e um UUID.
   */
  async registrarEnvioAoCliente(quoteId: string, canal: 'email' | 'whatsapp'): Promise<void> {
    try {
      const { error } = await untypedRpc('registrar_envio_orcamento', {
        p_quote_id: quoteId,
        p_canal: canal,
      });
      if (error) console.warn('[quoteService] registro de envio ao cliente nao gravado:', error?.code ?? error);
    } catch (err) {
      console.warn('[quoteService] registro de envio ao cliente falhou:', err);
    }
  },

  /** `avisarCliente: false`: quem chama já cuida da mensagem ao cliente ("Enviar ao cliente"). */
  async updateQuoteStatus(
    quoteId: string,
    status: Quote['status'],
    { avisarCliente = true }: { avisarCliente?: boolean } = {},
  ) {
    assertQuoteStatusWritableInGifts(status); // approved/rejected/converted: só o Champions grava
    // Fetch current status + email fields in one query to avoid a second round-trip.
    const { data: current, error: fetchErr } = await supabase
      .from('quotes') // rls-allow: SELECT por id; RLS (can_access_quote) valida ownership
      .select('status, client_email, client_name, quote_number, total, valid_until')
      .eq('id', quoteId)
      .single();
    if (fetchErr) throw fetchErr;
    if (!current) throw new Error('Orçamento não encontrado');

    const fromStatus = current.status as QuoteStatus;
    const toStatus = status as QuoteStatus;
    if (fromStatus !== toStatus && !isValidQuoteTransition(fromStatus, toStatus)) {
      const fromLabel = QUOTE_STATUS_CONFIG[fromStatus]?.label ?? fromStatus;
      const toLabel = QUOTE_STATUS_CONFIG[toStatus]?.label ?? toStatus;
      // Telemetria: transição bloqueada pelo FE (QUOTE_VALID_TRANSITIONS).
      logInvalidStatusTransition({
        quoteId,
        from: fromStatus,
        to: toStatus,
        reason: 'not_allowed_by_config',
        source: 'service',
      });
      throw new Error(`Transição de status inválida: "${fromLabel}" → "${toLabel}"`);
    }

    // rls-allow: UPDATE de status por id; RLS (can_access_quote) valida ownership
    // CAS: o UPDATE só vale se o status ainda for o lido acima. Duas transições
    // válidas concorrentes (gerente aprova, vendedor cancela) perderiam uma das
    // escritas — 0 linhas afetadas significa conflito, não sucesso.
    const { data: written, error } = await supabase
      .from('quotes') // rls-allow: UPDATE de status por id; can_access_quote valida ownership
      .update({ status })
      .eq('id', quoteId)
      .eq('status', fromStatus)
      .select('id');
    if (error) {
      // Defesa-em-profundidade: se o banco rejeitar o status via CHECK
      // `valid_quote_status` (SQLSTATE 23514), emite telemetria e devolve erro
      // claro. FE e DB estão ALINHADOS nos 10 status (verificado 2026-06-25 via
      // pg_constraint), então este ramo NÃO dispara hoje — existe apenas para
      // flagrar um futuro 11º status adicionado no FE sem a migration par.
      const pgError = error as { code?: string; message?: string; hint?: string | null };
      const isCheckViolation =
        pgError.code === '23514' || /valid_quote_status/i.test(pgError.message ?? '');
      if (isCheckViolation) {
        logInvalidStatusTransition({
          quoteId,
          from: fromStatus,
          to: toStatus,
          reason: 'db_check_violation',
          source: 'db',
          dbError: {
            code: pgError.code,
            hint: pgError.hint ?? null,
            constraint: 'valid_quote_status',
          },
        });
        throw new Error(
          `Status "${toStatus}" rejeitado pela constraint valid_quote_status do banco.`,
        );
      }
      throw error;
    }

    if (!written || written.length === 0) {
      logInvalidStatusTransition({
        quoteId,
        from: fromStatus,
        to: toStatus,
        reason: 'concurrent_change',
        source: 'db',
      });
      throw new QuoteStatusTransitionError({
        quoteId,
        fromStatus,
        toStatus,
        reason: 'conflict',
        source: 'service',
      });
    }

    // FIX-E01: fire transactional email for status changes that the client cares about.
    // Fire-and-forget — never throw; a broken email must never roll back the status change.
    const eventType = EMAIL_STATUS_MAP[toStatus];
    if (avisarCliente && eventType && current.client_email) {
      sendTransactionalEmail({
        event_type: eventType,
        recipient_email: current.client_email as string,
        recipient_name: current.client_name ?? undefined,
        data: {
          quote_number: current.quote_number,
          total: current.total,
          valid_until: current.valid_until ?? null,
        },
      }).catch((err) => {
        logger.error('[quoteService.updateQuoteStatus] Email send failed (non-fatal):', err);
      });
    }
  },

  async deleteQuote(quoteId: string) {
    // rls-allow: DELETE por id; RLS (org_admins_delete_quotes) valida permissão
    const { data, error } = await supabase.from('quotes').delete().eq('id', quoteId).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('Sem permissão para excluir este orçamento');
  },

  async fetchTechniques(): Promise<PersonalizationTechnique[]> {
    const result = await dbInvoke<PersonalizationTechnique>({
      table: 'personalization_techniques',
      operation: 'select',
      filters: { is_active: true },
      orderBy: { column: 'name', ascending: true },
      limit: 100,
    });
    return result.records || [];
  },

  async logHistory(
    quoteId: string,
    userId: string,
    action: string,
    description: string,
    options?: Record<string, unknown>,
  ) {
    const { error } = await supabase.from('quote_history').insert({
      quote_id: quoteId,
      user_id: userId,
      action,
      description,
      field_changed: typeof options?.fieldChanged === 'string' ? options.fieldChanged : null,
      old_value: typeof options?.oldValue === 'string' ? options.oldValue : null,
      new_value: typeof options?.newValue === 'string' ? options.newValue : null,
      metadata: (options?.metadata ?? {}) as Json,
    });

    if (error) {
      logger.error('[quoteService.logHistory] Failed to log history:', error);
      // We don't necessarily want to crash the whole operation if history logging fails,
      // but we should at least log it. Other service methods throw errors.
      // throw error;
    }
  },
};
