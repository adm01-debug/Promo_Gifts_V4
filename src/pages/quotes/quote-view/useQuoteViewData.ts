/**
 * Hook to manage QuoteViewPage state and data fetching.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useQuotes, type Quote } from '@/hooks/quotes';
import { useAuth } from '@/contexts/AuthContext';
import { selectCrmById } from '@/lib/crm-db';
import { toast } from 'sonner';
import { generateProposalPDFv2, downloadPDF } from '@/utils/proposalPdfReactGenerator';
import { type ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';
import { parseStoredFreightPlan } from '@/lib/freight';
import {
  formatCurrency as formatCurrencyHelper,
  calcPersTotal,
  formatCNPJ,
} from '@/pages/quotes/quote-view/QuoteActionHandlers';
import { applyNegotiationMarkup } from '@/hooks/quotes/quoteMarkup';
import { useQuoteIssuerCompany } from '@/hooks/quotes/useQuoteIssuerCompany';

type QuoteClientCompany = {
  cnpj?: string | null;
  bitrix_company_id?: number | string | null;
  bitrix_id?: number | string | null;
};

export const QUOTE_VIEW_LOAD_TIMEOUT_MS = 8_000;

class QuoteViewLoadTimeoutError extends Error {
  constructor() {
    super('A consulta excedeu o tempo máximo de 8 segundos.');
    this.name = 'QuoteViewLoadTimeoutError';
  }
}

async function withQuoteLoadTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new QuoteViewLoadTimeoutError()),
          QUOTE_VIEW_LOAD_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function useQuoteViewData(id: string | undefined) {
  const { fetchQuote, logQuoteHistory, duplicateQuote, deleteQuote } = useQuotes();
  const { user, profile } = useAuth();

  const [quote, setQuote] = useState<Quote | null>(null);
  const [isLoadingQuote, setIsLoadingQuote] = useState(true);
  const [quoteLoadError, setQuoteLoadError] = useState<string | null>(null);
  const [clientCnpj, setClientCnpj] = useState<string | undefined>(undefined);
  const [bitrixCompanyId, setBitrixCompanyId] = useState<string | null>(null);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  // DD-133 (decisão do dono, 08/12/2026): empresa que fatura, escolhida no orçamento.
  const issuerCompany = useQuoteIssuerCompany(quote?.id);
  const [syncingTarget, setSyncingTarget] = useState<'all' | 'bitrix' | 'pc' | null>(null);
  const isSyncing = syncingTarget !== null;
  const loadRequestRef = useRef(0);

  const loadQuote = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    if (!id) {
      setQuote(null);
      setQuoteLoadError(null);
      setIsLoadingQuote(false);
      return;
    }

    setIsLoadingQuote(true);
    setQuoteLoadError(null);
    setClientCnpj(undefined);
    setBitrixCompanyId(null);

    let data: Quote | null;
    try {
      data = await withQuoteLoadTimeout(fetchQuote(id));
    } catch (error) {
      if (requestId !== loadRequestRef.current) return;
      const message =
        error instanceof QuoteViewLoadTimeoutError
          ? 'A consulta demorou mais de 8 segundos. Verifique a conexão e tente novamente.'
          : 'Ocorreu um erro inesperado. Tente novamente.';
      setQuote(null);
      setQuoteLoadError(message);
      toast.error('Não foi possível carregar o orçamento', { description: message });
      setIsLoadingQuote(false);
      return;
    }

    if (requestId !== loadRequestRef.current) return;
    setQuote(data);
    setIsLoadingQuote(false);
    // Prefer CNPJ stored on the quote (snapshot at creation) over live company data.
    if (data?.client_cnpj) setClientCnpj(formatCNPJ(data.client_cnpj));
    if (data?.client_id) {
      try {
        const company = await selectCrmById<QuoteClientCompany>('companies', data.client_id);
        // Do NOT re-populate the CNPJ from the live company: the quote's client_cnpj is the
        // source of truth and may have been intentionally cleared (clearable-CNPJ migrations
        // 20260620120000/160000). Re-filling it here would resurrect a CNPJ the user removed.
        const bId = company?.bitrix_company_id ?? company?.bitrix_id;
        if (bId && requestId === loadRequestRef.current) setBitrixCompanyId(String(bId));
      } catch {
        // Company not found
      }
    }
  }, [fetchQuote, id]);

  useEffect(() => {
    void loadQuote();
    return () => {
      loadRequestRef.current += 1;
    };
  }, [loadQuote]);

  const proposalData: ProposalTemplateData | null = useMemo(() => {
    if (!quote) return null;
    // Reaplica a margem de negociação aos valores apresentados ao cliente, para o
    // PDF bater com o total persistido (lista/WhatsApp). No-op quando markup = 0.
    const markedItems = applyNegotiationMarkup(quote.items || [], quote.negotiation_markup_percent);
    const prodSub = markedItems.reduce((s, i) => s + i.quantity * i.unit_price, 0);
    const persSub = markedItems.reduce(
      (s, i) =>
        s +
        (i.personalizations || []).reduce(
          (ps: number, p: { total_cost?: number }) =>
            ps + calcPersTotal(p.total_cost || 0, i.quantity),
          0,
        ),
      0,
    );
    const fullSubtotal = prodSub + persSub;
    const discountValue = quote.discount_percent
      ? Math.round(fullSubtotal * (quote.discount_percent / 100) * 100) / 100
      : quote.discount_amount || 0;
    // Apenas 'fob_pre' (FOB Pré-negociado) tem custo no total. 'fob' = cliente paga, sem cost.
    const shipValue = quote.shipping_type === 'fob_pre' ? quote.shipping_cost || 0 : 0;
    const computedTotal = fullSubtotal - discountValue + shipValue;

    // Persisted subtotal/discount/total are the SSOT: calculateQuoteTotals scales the
    // aggregate once, whereas the per-line markup above rounds each unit price, so
    // re-summing diverges by a few cents from what the list/dashboard/WhatsApp show
    // (quote.total). Prefer the persisted values so the PDF total matches; fall back to the
    // computed values for legacy rows that never persisted them.
    const hasPersistedTotals = typeof quote.subtotal === 'number' && quote.subtotal > 0;
    const displaySubtotal = hasPersistedTotals ? quote.subtotal : fullSubtotal;
    const displayDiscount =
      hasPersistedTotals && typeof quote.discount_amount === 'number'
        ? quote.discount_amount
        : discountValue;
    const displayTotal =
      typeof quote.total === 'number' && quote.total > 0 ? quote.total : computedTotal;

    return {
      quoteNumber: (quote.quote_number || '').replace(/\s+/g, ''),
      date: quote.created_at
        ? format(new Date(quote.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
        : '',
      validUntil: quote.valid_until
        ? format(parseISO(quote.valid_until), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
        : '30 dias',
      client: {
        name: quote.client_company || quote.client_name || 'Não especificado',
        phone: quote.client_phone || undefined,
        company: quote.client_company || undefined,
        contactName: quote.client_name || undefined,
        cnpj: clientCnpj,
      },
      seller: {
        name: profile?.full_name || user?.email || 'Vendedor',
        email: user?.email || undefined,
        // Profile has no signature URL field; left undefined until one exists.
        signatureUrl: undefined,
      },
      items: markedItems.map((item) => ({
        name: item.product_name,
        sku: item.product_sku || undefined,
        supplier_sku: item.product_sku || undefined,
        // product_sku já contém o código composto da variante (ex.: "94297-7.1")
        // quando o item foi adicionado com cor/variação selecionada.
        composedCode: item.product_sku || undefined,
        colorHex: item.color_hex || undefined,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        color: item.color_name || undefined,
        imageUrl: item.product_image_url || undefined,
        bitrix_product_id: item.bitrix_product_id ?? null,
        kit_group_id: item.kit_group_id || null,
        kit_name: item.kit_name || null,

        personalizations:
          item.personalizations?.map((p) => ({
            technique_name: p.technique_name || 'Personalizacao',
            location_name: p.location_name || undefined,
            colors_count: p.colors_count || 1,
            width_cm: p.width_cm || undefined,
            height_cm: p.height_cm || undefined,
            area_cm2: p.area_cm2 || undefined,
            unit_cost: p.unit_cost || 0,
            setup_cost: p.setup_cost || 0,
            total_cost: p.total_cost || 0,
            notes: p.notes || undefined,
          })) ?? [],
      })),
      subtotal: displaySubtotal,
      discount: displayDiscount || undefined,
      shippingCost: quote.shipping_cost || undefined,
      shippingType: quote.shipping_type || undefined,
      total: displayTotal,
      notes: quote.notes || undefined,
      paymentTerms: quote.payment_terms || undefined,
      deliveryTime: quote.delivery_time || undefined,
      freightPlan: quote.freight_plan ? parseStoredFreightPlan(quote.freight_plan) : null,
      showFreightPlanToClient: quote.show_freight_plan_to_client === true,
      // Sem empresa escolhida = null: o rodapé sai sem CNPJ e sem razão social.
      issuer: issuerCompany.issuer,
    };
  }, [quote, user, profile, clientCnpj, issuerCompany.issuer]);

  // ── Action Handlers ──
  const handleDownloadPDF = async () => {
    if (!proposalData) return;
    setIsGeneratingPDF(true);
    try {
      const blob = await generateProposalPDFv2(proposalData, {
        isDraft: quote?.status === 'draft',
      });
      downloadPDF(
        blob,
        `proposta-${(quote?.quote_number || 'sem-numero').replace(/\s+/g, '')}.pdf`,
      );
      toast.success('PDF gerado com sucesso!');
    } catch {
      toast.error('Erro ao gerar PDF');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const approvalLink = useMemo(
    () => (quote ? `${window.location.origin}/orcamentos/${quote.id}` : null),
    [quote],
  );

  const handleShareLink = () => {
    if (!approvalLink) return;
    void navigator.clipboard
      .writeText(approvalLink)
      .then(() => toast.success('Link copiado!'))
      .catch(() => toast.error('Não foi possível copiar o link'));
  };

  const handleWhatsAppShare = () => {
    const lines = [
      `📋 *Proposta Comercial ${quote?.quote_number ?? ''}*`,
      '',
      `💰 Valor Total: *${formatCurrencyHelper(quote?.total || 0)}*`,
    ];
    if (quote?.valid_until) {
      lines.push(
        `📅 Válida até: ${format(parseISO(quote.valid_until), 'dd/MM/yyyy', { locale: ptBR })}`,
      );
    }
    lines.push('', 'Qualquer dúvida, estou à disposição! 😊');
    const message = encodeURIComponent(lines.join('\n'));
    const phone = quote?.client_phone?.replace(/\D/g, '') ?? '';
    const url = phone
      ? `https://wa.me/55${phone}?text=${message}`
      : `https://wa.me/?text=${message}`;
    window.open(url, '_blank');
    toast.success('WhatsApp aberto!');
  };

  const handleSyncBitrix = async () => {
    if (!quote || !proposalData) return;
    setSyncingTarget((prev) => prev ?? 'bitrix');
    try {
      const { syncQuoteToBitrix } = await import('./QuoteBitrixSync');
      const result = await syncQuoteToBitrix({
        quote,
        proposalData,
        bitrixCompanyId,
        userEmail: user?.email,
        logQuoteHistory,
        onBitrixCompanyIdFound: (newId) => setBitrixCompanyId(newId),
      });
      if (result.success && result.updatedQuote) {
        setQuote((prev) => (prev ? { ...prev, ...result.updatedQuote } : prev));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'erro desconhecido';
      toast.error('Erro ao sincronizar com Bitrix24', { description: msg });
    } finally {
      setSyncingTarget(null);
    }
  };

  const handleSyncPromoChampions = async () => {
    if (!quote) return;
    setSyncingTarget((prev) => prev ?? 'pc');
    try {
      const { syncQuoteToPromoChampions } = await import('./QuotePromoChampionsSync');
      await syncQuoteToPromoChampions({
        quote,
        userEmail: user?.email,
        logQuoteHistory,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'erro desconhecido';
      toast.error('Erro ao sincronizar com Promo Champions', { description: msg });
    } finally {
      setSyncingTarget(null);
    }
  };

  const handleSyncAll = async () => {
    if (!quote || !proposalData) return;
    setSyncingTarget('all');
    try {
      // Bitrix primeiro (transiciona status→sent). PC em seguida, independente do
      // resultado — falha em um destino não bloqueia o outro.
      const results = await Promise.allSettled([
        (async () => {
          const { syncQuoteToBitrix } = await import('./QuoteBitrixSync');
          const r = await syncQuoteToBitrix({
            quote,
            proposalData,
            bitrixCompanyId,
            userEmail: user?.email,
            logQuoteHistory,
            onBitrixCompanyIdFound: (newId) => setBitrixCompanyId(newId),
          });
          if (r.success && r.updatedQuote) {
            setQuote((prev) => (prev ? { ...prev, ...r.updatedQuote } : prev));
          }
          return r;
        })(),
        (async () => {
          const { syncQuoteToPromoChampions } = await import('./QuotePromoChampionsSync');
          return syncQuoteToPromoChampions({
            quote,
            userEmail: user?.email,
            logQuoteHistory,
          });
        })(),
      ]);
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length === results.length) {
        toast.error('Falha ao sincronizar em ambos os destinos');
      } else if (failed.length > 0) {
        const rejected = failed[0] as PromiseRejectedResult;
        const msg = rejected.reason instanceof Error ? rejected.reason.message : 'erro parcial';
        toast.warning('Sincronização parcial', { description: msg });
      }
    } finally {
      setSyncingTarget(null);
    }
  };

  return {
    quote,
    setQuote,
    isLoadingQuote,
    quoteLoadError,
    loadQuote,
    clientCnpj,
    bitrixCompanyId,
    isGeneratingPDF,
    isSyncing,
    syncingTarget,
    proposalData,
    issuerCompany,
    approvalLink,
    // Actions
    handleDownloadPDF,
    handleWhatsAppShare,
    handleShareLink,
    handleSyncBitrix,
    handleSyncPromoChampions,
    handleSyncAll,
    // Quotes
    fetchQuote,
    logQuoteHistory,
    duplicateQuote,
    deleteQuote,
  };
}
