/**
 * Faixa de custo do fornecedor por tiragem (quantidade pedida).
 *
 * DD-134 (decisão do dono, 08/12/2026): o custo do item usa a faixa de preço do fornecedor
 * da quantidade pedida. Fora da faixa conhecida (ex.: quantidade menor que a quantidade de
 * referência da Só Marcas, ou menor que a primeira faixa da SPOT) o item sai como
 * "preço a confirmar" e o Compras pede o preço daquela tiragem. Nunca se usa, em silêncio,
 * o preço de outra faixa.
 *
 * Fonte dos dados: `variant_supplier_sources.cost_price_1..5` + `min_qty_1..5`
 * (SPOT: Price1..Price5 com a quantidade de cada faixa; Só Marcas: só a faixa 1, cuja
 * quantidade é a de referência do produto).
 */

/** Faixa só vale com quantidade E preço informados; nada de quantidade inventada. */
export interface SupplierCostTier {
  minQty: number;
  cost: number;
}

export interface SupplierTierSource {
  cost_price_1?: number | null;
  cost_price_2?: number | null;
  cost_price_3?: number | null;
  cost_price_4?: number | null;
  cost_price_5?: number | null;
  min_qty_1?: number | null;
  min_qty_2?: number | null;
  min_qty_3?: number | null;
  min_qty_4?: number | null;
  min_qty_5?: number | null;
}

// DD-134 (decisão do dono, 08/12/2026): o fornecedor guarda no máximo 5 faixas por variante.
export const SUPPLIER_COST_TIER_COUNT = 5;

/**
 * Por que o custo não saiu: `below_first_tier` (há faixas, mas a quantidade é menor que a primeira:
 * o Compras precisa informar o preço), `invalid_quantity` (não é inteiro positivo) ou `no_tiers`
 * (nenhuma faixa conhecida para a variante).
 */
export type SupplierCostTierMissReason = 'below_first_tier' | 'invalid_quantity' | 'no_tiers';

export type SupplierCostTierResult<T extends SupplierCostTier = SupplierCostTier> =
  { status: 'found'; tier: T } | { status: 'to_confirm'; reason: SupplierCostTierMissReason };

const isPositive = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Lê as faixas completas (quantidade e custo > 0) de uma linha de `variant_supplier_sources`. */
export function buildSupplierCostTiers(source: SupplierTierSource): SupplierCostTier[] {
  const pairs: ReadonlyArray<readonly [unknown, unknown]> = [
    [source.cost_price_1, source.min_qty_1],
    [source.cost_price_2, source.min_qty_2],
    [source.cost_price_3, source.min_qty_3],
    [source.cost_price_4, source.min_qty_4],
    [source.cost_price_5, source.min_qty_5],
  ];
  const tiers: SupplierCostTier[] = [];
  for (const [cost, minQty] of pairs.slice(0, SUPPLIER_COST_TIER_COUNT)) {
    if (isPositive(cost) && isPositive(minQty)) tiers.push({ minQty, cost });
  }
  return tiers.sort((a, b) => a.minQty - b.minQty);
}

/**
 * Escolhe a faixa da quantidade: a de maior `minQty` que não passa da quantidade.
 * Empate de `minQty`: vale o menor custo. Nunca cai para outra faixa.
 */
export function selectSupplierCostTier<T extends SupplierCostTier>(
  tiers: readonly T[],
  quantity: number,
): SupplierCostTierResult<T> {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { status: 'to_confirm', reason: 'invalid_quantity' };
  }
  const valid = tiers.filter((t) => isPositive(t.minQty) && isPositive(t.cost));
  if (valid.length === 0) return { status: 'to_confirm', reason: 'no_tiers' };

  let best: T | null = null;
  for (const t of valid) {
    if (t.minQty > quantity) continue;
    if (
      best === null ||
      t.minQty > best.minQty ||
      (t.minQty === best.minQty && t.cost < best.cost)
    ) {
      best = t;
    }
  }
  return best === null
    ? { status: 'to_confirm', reason: 'below_first_tier' }
    : { status: 'found', tier: best };
}
