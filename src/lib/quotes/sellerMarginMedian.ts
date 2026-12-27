import { supabase } from '@/integrations/supabase/client';
import * as QuoteCalc from '@/logic/quotes/calculations';
import { lerCustosVisiveis } from './productCosts';

/**
 * Mediana da margem real dos últimos orçamentos fechados do vendedor, com o custo de hoje e a
 * mesma conta do orçamento aberto. Orçamento com item sem custo fica de fora. `null` = não há
 * com o que comparar, ou quem está logado não pode ver custo.
 */
export async function lerMedianaDeMargem(sellerId: string): Promise<number | null> {
  const { data: fechados, error } = await supabase
    .from('quotes')
    .select('id')
    .eq('seller_id', sellerId)
    .in('status', ['converted', 'approved'])
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !fechados?.length) return null;

  const { data: itens, error: erroItens } = await supabase
    .from('quote_items')
    .select(
      'quote_id, product_id, quantity, unit_price, personalization_cost, selected_packaging_unit_cost',
    )
    .in(
      'quote_id',
      fechados.map((q) => q.id),
    );
  if (erroItens || !itens?.length) return null;

  const ids = [...new Set(itens.flatMap((i) => (i.product_id ? [i.product_id] : [])))];
  const custos = await lerCustosVisiveis(ids);
  if (custos.size === 0) return null;

  const margens = fechados
    .map((q) => {
      const doOrcamento = itens.filter((i) => i.quote_id === q.id);
      if (doOrcamento.length === 0) return null;
      return QuoteCalc.calculateRealMarginPercent(
        doOrcamento.map((i) => ({
          quantity: i.quantity,
          revenue: i.quantity * i.unit_price,
          productCost: i.product_id ? custos.get(i.product_id) : null,
          personalizationCost: i.personalization_cost,
          packagingCost: (i.selected_packaging_unit_cost ?? 0) * i.quantity,
        })),
      );
    })
    .filter((m): m is number => m !== null)
    .sort((a, b) => a - b);
  return margens.length > 0 ? margens[Math.floor(margens.length / 2)] : null;
}
