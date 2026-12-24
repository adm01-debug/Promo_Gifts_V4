import { useMemo } from 'react';
import type { FreightProductLabels } from '@/components/freight-plan/FreightMissingActions';
import { parseStoredFreightPlan } from '@/lib/freight';
import type { Quote } from '@/hooks/quotes';

/**
 * Frete: o plano de volumes salvo pelo vendedor no builder. Em leitura não há
 * switch — o que foi salvo na edição é o que aparece (etapa 66).
 */
export function useFreightPlanView(quote: Quote | null | undefined) {
  return useMemo(() => {
    if (!quote) return null;
    const resultado = parseStoredFreightPlan(quote.freight_plan);
    if (resultado.status !== 'ok') return null;
    const products: FreightProductLabels = new Map(
      (quote.items ?? []).map((item) => [
        item.product_id,
        { name: item.product_name, sku: item.product_sku ?? '' },
      ]),
    );
    return { plan: resultado.plan, products };
  }, [quote]);
}
