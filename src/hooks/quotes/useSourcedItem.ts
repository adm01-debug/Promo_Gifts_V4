/** Item fora do catálogo no construtor: se aparece, sugestões e valor sempre atualizado. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrgId } from '@/hooks/common/useCurrentOrgId';
import { useDebounce } from '@/hooks/common/useDebounce';
import { invokeCrmDb } from '@/lib/crm-db';
import {
  fetchCanInformCost,
  fetchLookalikes,
  fetchManualItemMode,
  fetchQuotationRequests,
  requestQuotation,
} from '@/lib/sourced-item/api';
import { isSourcedItem, pricingPatch } from '@/lib/sourced-item/item';
import { repriceSourcedItem } from '@/lib/sourced-item/lines';
import { reasonMessage, toSourcedItemError } from '@/lib/sourced-item/messages';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

export const SOURCED_KEY = 'sourced-item';
const REPRICE_DELAY_MS = 700;
const UPDATE_FAILED = 'Não foi possível atualizar o valor do item.';

export function useSourcedContext() {
  const { user } = useAuth();
  const organizationId = useCurrentOrgId();
  return { organizationId, userId: user?.id ?? null };
}

/** Só aparece com a chave ligada e as funções no banco; erro de leitura também esconde. */
export function useSourcedItemAvailability() {
  const { organizationId, userId } = useSourcedContext();
  const mode = useQuery({
    queryKey: [SOURCED_KEY, 'mode'],
    queryFn: fetchManualItemMode,
    staleTime: 60_000,
    retry: 1,
  });
  const on = mode.data === 'automatico';
  const permission = useQuery({
    queryKey: [SOURCED_KEY, 'can-cost', userId],
    queryFn: fetchCanInformCost,
    enabled: on && !!userId,
    staleTime: 60_000,
    refetchOnMount: 'always',
    retry: 1,
  });
  return {
    available: on && !!organizationId && !!userId && typeof permission.data === 'boolean',
    canInformCost: permission.data === true,
  };
}

export function useCatalogLookalikes(name: string) {
  const term = useDebounce(name.trim(), 400);
  return useQuery({
    queryKey: [SOURCED_KEY, 'lookalikes', term],
    queryFn: () => fetchLookalikes(term),
    enabled: term.length >= 3 && term.length <= 200,
    staleTime: 60_000,
  });
}

export interface SupplierSuggestion {
  id: string;
  name: string;
}

/** Fornecedores do cadastro (Singu). Sem resposta, o vendedor escreve o nome. */
export function useSupplierSuggestions(text: string) {
  const term = useDebounce(text.trim(), 400);
  return useQuery({
    queryKey: [SOURCED_KEY, 'suppliers', term],
    queryFn: async (): Promise<SupplierSuggestion[]> => {
      const { data } = await invokeCrmDb<
        { id: string; razao_social: string | null; nome_fantasia: string | null }[]
      >({
        table: 'companies',
        operation: 'search',
        search: { column: 'razao_social', term },
        filters: { deleted_at: null, is_supplier: true },
        select: 'id,razao_social,nome_fantasia',
        limit: 6,
      });
      return (data ?? []).flatMap((c) => {
        const name = c.nome_fantasia || c.razao_social;
        return name ? [{ id: c.id, name }] : [];
      });
    },
    enabled: term.length >= 2,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

const lineKey = (item: QuoteItem): string => item.id ?? item.product_sku ?? item.product_name;

/**
 * Mudou a quantidade, o banco decide de novo o valor antes de salvar. Devolve a função que a
 * linha usa em "Atualizar valor".
 */
export function useSourcedItemSync(
  items: readonly QuoteItem[],
  setItems: (update: (prev: QuoteItem[]) => QuoteItem[]) => void,
) {
  const { organizationId, userId } = useSourcedContext();
  const priced = useRef(new Map<string, number>());
  const stale = items.filter((item) => {
    if (!isSourcedItem(item)) return false;
    const known = priced.current.get(lineKey(item));
    if (known === undefined) priced.current.set(lineKey(item), item.quantity);
    return known !== undefined && known !== item.quantity;
  });
  const staleRef = useRef(stale);
  staleRef.current = stale;
  const staleKey = stale.map((item) => `${lineKey(item)}:${item.quantity}`).join('|');

  useEffect(() => {
    if (!staleKey || !organizationId || !userId) return undefined;
    const reprice = async (item: QuoteItem) => {
      const key = lineKey(item);
      priced.current.set(key, item.quantity);
      try {
        const result = await repriceSourcedItem(item, { organizationId, userId });
        setItems((prev) =>
          // Resposta de uma quantidade que já mudou de novo não vale.
          prev.map((line) =>
            lineKey(line) === key && line.quantity === item.quantity
              ? { ...line, ...pricingPatch(result) }
              : line,
          ),
        );
      } catch (error) {
        toast.error(UPDATE_FAILED, {
          description: toSourcedItemError(error, 'Use "Atualizar valor" na linha do item.')
            .message,
        });
      }
    };
    const timer = setTimeout(() => {
      staleRef.current.forEach((item) => {
        reprice(item).catch(() => toast.error(UPDATE_FAILED));
      });
    }, REPRICE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [staleKey, organizationId, userId, setItems]);

  return useCallback(
    (index: number, patch: Partial<QuoteItem>) =>
      setItems((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line))),
    [setItems],
  );
}

/** Cotação e valor de uma linha cotada. */
export function useSourcedLine(item: QuoteItem, onChange: (patch: Partial<QuoteItem>) => void) {
  const { organizationId, userId } = useSourcedContext();
  const [busy, setBusy] = useState(false);
  const requests = useQuery({
    queryKey: [SOURCED_KEY, 'request', item.id],
    queryFn: () => fetchQuotationRequests(item.id ? [item.id] : []),
    enabled: !!item.id,
    staleTime: 30_000,
  });
  const request = item.id ? (requests.data?.get(item.id) ?? null) : null;

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(toSourcedItemError(error, fallback).message);
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    request,
    isError: requests.isError,
    update: () =>
      run(async () => {
        if (!organizationId || !userId) return;
        const result = await repriceSourcedItem(item, { organizationId, userId });
        onChange(pricingPatch(result));
        if (result.price_status === 'firme') toast.success('Valor atualizado. Salve o orçamento.');
        else toast.info(reasonMessage(result.motivo) ?? 'O valor segue em confirmação.');
      }, UPDATE_FAILED),
    askQuote: () =>
      run(async () => {
        if (!item.id) return;
        await requestQuotation(item.id, item.quote_request ?? {});
        await requests.refetch();
        toast.success('Cotação pedida a Compras.');
      }, 'Não foi possível pedir a cotação.'),
  };
}
