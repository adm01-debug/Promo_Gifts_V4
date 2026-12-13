/**
 * useVariantSaleMultiplier (Medallion 4.3)
 *
 * Múltiplo de venda do fornecedor (`variant_supplier_sources.sale_multiplier`):
 * só vale mostrar quando for maior que 1 (hoje só ~128 variantes XBZ). Para os
 * demais produtos nada muda na tela.
 *
 * Lê apenas `variant_id`, `sale_multiplier` e `is_preferred` — nunca colunas de
 * custo. Falha de leitura (ex.: perfil sem grant na tabela) é silenciosa: o
 * múltiplo é informação acessória e não pode derrubar a página do produto.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const log = createClientLogger('products.sale-multiplier');

const STALE_MS = 10 * 60 * 1000;

interface VariationLike {
  id: string;
}

export interface SaleMultiplierRow {
  variant_id: string | null;
  sale_multiplier: number | null;
  is_preferred: boolean | null;
}

/** Múltiplo válido = inteiro > 1; 0, 1, nulo ou inválido não mostram nada. */
function validMultiplier(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 1 ? value : null;
}

/**
 * Escolhe o múltiplo a exibir: o da variante selecionada (fonte preferida primeiro);
 * sem seleção (ou sem múltiplo nela), o maior múltiplo > 1 entre as variantes.
 */
export function pickSaleMultiplier(
  rows: readonly SaleMultiplierRow[],
  selectedVariantId?: string | null,
): number | null {
  if (selectedVariantId) {
    const own = rows
      .filter((r) => r.variant_id === selectedVariantId)
      .sort((a, b) => Number(b.is_preferred === true) - Number(a.is_preferred === true));
    for (const row of own) {
      const multiplier = validMultiplier(row.sale_multiplier);
      if (multiplier !== null) return multiplier;
    }
  }
  let best: number | null = null;
  for (const row of rows) {
    const multiplier = validMultiplier(row.sale_multiplier);
    if (multiplier !== null && (best === null || multiplier > best)) best = multiplier;
  }
  return best;
}

export function useVariantSaleMultiplier(
  variations: readonly VariationLike[] | null | undefined,
  selectedVariantId: string | null | undefined,
): number | null {
  const ids = useMemo(
    () => [...new Set((variations ?? []).map((v) => v.id).filter(Boolean))].sort(),
    [variations],
  );

  const { data } = useQuery({
    queryKey: ['products', 'sale-multiplier', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: STALE_MS,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<SaleMultiplierRow[]> => {
      const { data: rows, error } = await supabase
        .from('variant_supplier_sources')
        .select('variant_id,sale_multiplier,is_preferred')
        .in('variant_id', ids)
        .eq('is_active', true)
        .gt('sale_multiplier', 1);
      if (error) {
        log.warn('leitura de sale_multiplier falhou', { message: error.message, ids: ids.length });
        return [];
      }
      return rows ?? [];
    },
  });

  return useMemo(
    () => pickSaleMultiplier(data ?? [], selectedVariantId),
    [data, selectedVariantId],
  );
}
