/**
 * Plano de volumes a gravar no orçamento: só o que foi calculado sobre os itens que estão
 * nele agora. O cartão que recalcula fica desmontado quando as condições estão recolhidas,
 * então o plano em memória pode ser de outra quantidade.
 */
import { computeItemsHash } from './planFreight';
import { toStoredFreightPlan, type StoredFreightPlan } from './planSchema';
import type { FreightPlan } from './types';

interface ItemDoOrcamento {
  product_id?: string | null;
  product_name?: string;
  quantity: number;
}

/** Mesma impressão digital de `useFreightPlan`: soma por produto, avulsos no fim. */
function hashDosItens(items: readonly ItemDoOrcamento[]): string {
  const porProduto = new Map<string, number>();
  const avulsos: ItemDoOrcamento[] = [];
  for (const item of items) {
    if (item.quantity === 0) continue;
    if (!item.product_id) avulsos.push(item);
    else porProduto.set(item.product_id, (porProduto.get(item.product_id) ?? 0) + item.quantity);
  }
  return computeItemsHash([
    ...[...porProduto].map(([productId, quantity]) => ({ productId, quantity })),
    ...avulsos.map((item, i) => ({
      productId: `avulso:${porProduto.size + i}:${item.product_name ?? ''}`,
      quantity: item.quantity,
    })),
  ]);
}

export function storedFreightPlanFor(
  plan: FreightPlan | null,
  items: readonly ItemDoOrcamento[],
): StoredFreightPlan | null {
  if (!plan || plan.itemsHash !== hashDosItens(items)) return null;
  return toStoredFreightPlan(plan);
}
