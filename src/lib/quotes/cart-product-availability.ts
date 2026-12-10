/**
 * cart-product-availability — guarda de produto descontinuado/inativo no
 * caminho carrinho → orçamento.
 *
 * O carrinho guarda uma fotografia do produto (`product_id` TEXT + preço
 * congelado). Se o produto for desativado depois disso, o orçamento sairia com
 * algo que a fábrica não fornece mais — o cliente aprova e o pedido não pode ser
 * atendido pelo preço cotado.
 */
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface CartItemRef {
  product_id?: string | null;
  product_name?: string | null;
}

export interface InactiveProductHit {
  productId: string;
  name: string;
}

interface ProductActiveRow {
  id: string;
  is_active: boolean | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Itens legados podem carregar SKU ou id externo em `product_id` (TEXT). */
export function isUuidLike(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Cruza os itens do carrinho com o status real do produto.
 * `product_id` que não existe em `products` fica de fora: desconhecido ≠ inativo.
 */
export function pickInactiveProducts(
  items: readonly CartItemRef[],
  rows: readonly ProductActiveRow[],
): InactiveProductHit[] {
  const inactiveIds = new Set(
    rows.filter((r) => r.is_active === false).map((r) => r.id.toLowerCase()),
  );
  if (inactiveIds.size === 0) return [];

  const hits = new Map<string, InactiveProductHit>();
  for (const item of items) {
    const productId = item.product_id?.trim();
    if (!productId || !isUuidLike(productId)) continue;
    if (!inactiveIds.has(productId.toLowerCase())) continue;
    if (hits.has(productId)) continue;
    hits.set(productId, {
      productId,
      name: item.product_name?.trim() || productId,
    });
  }
  return Array.from(hits.values());
}

export function inactiveProductsMessage(hits: readonly InactiveProductHit[]): string {
  const names = hits.map((h) => h.name);
  const shown = names.slice(0, 3).join(', ');
  const suffix = names.length > 3 ? ` e mais ${names.length - 3}` : '';
  return `Produtos descontinuados no carrinho: ${shown}${suffix}. Remova-os antes de gerar o orçamento.`;
}

/**
 * Falha de leitura não bloqueia a venda: sem status confiável, segue o fluxo
 * normal e registra o ocorrido para investigação.
 */
export async function findInactiveCartProducts(
  items: readonly CartItemRef[],
): Promise<InactiveProductHit[]> {
  const ids = Array.from(
    new Set(
      items
        .map((i) => i.product_id?.trim())
        .filter((id): id is string => !!id && isUuidLike(id)),
    ),
  );
  if (ids.length === 0) return [];

  try {
    const { data, error } = await supabase
      .from('products')
      .select('id, is_active')
      .in('id', ids)
      .overrideTypes<ProductActiveRow[], { merge: false }>();
    if (error) {
      logger.warn('[cart-product-availability] falha ao ler is_active dos produtos', {
        error,
        count: ids.length,
      });
      return [];
    }
    return pickInactiveProducts(items, data ?? []);
  } catch (err) {
    logger.warn('[cart-product-availability] exceção ao ler is_active dos produtos', { err });
    return [];
  }
}
