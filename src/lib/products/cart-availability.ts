/**
 * Separa os itens de um carrinho entre os que ainda dá para orçar e os que
 * saíram de linha (`products.is_active = false`).
 *
 * Um orçamento com produto descontinuado é aprovado pelo cliente e não pode ser
 * atendido pelo preço cotado. Os itens inválidos não entram no orçamento; o
 * vendedor recebe aviso com os nomes.
 */
export interface CartAvailabilityItem {
  productId: string;
  productName: string;
}

export interface CartAvailabilitySplit<T extends CartAvailabilityItem> {
  available: T[];
  unavailable: T[];
}

/** `inactiveProductIds` vazio = nada bloqueado (leitura ainda não feita ou falhou). */
export function splitCartItemsByAvailability<T extends CartAvailabilityItem>(
  items: readonly T[],
  inactiveProductIds: ReadonlySet<string>,
): CartAvailabilitySplit<T> {
  const available: T[] = [];
  const unavailable: T[] = [];
  for (const item of items) {
    if (inactiveProductIds.has(item.productId)) unavailable.push(item);
    else available.push(item);
  }
  return { available, unavailable };
}

const MAX_NAMES = 3;

function nameList(names: readonly string[]): string {
  if (names.length <= MAX_NAMES) return names.join(', ');
  return `${names.slice(0, MAX_NAMES).join(', ')} e mais ${names.length - MAX_NAMES}`;
}

export interface CartUnavailableMessage {
  title: string;
  description: string;
}

/** Texto do aviso quando há item fora de linha; `null` quando não há. */
export function buildCartUnavailableMessage(
  unavailable: readonly CartAvailabilityItem[],
  remainingCount: number,
): CartUnavailableMessage | null {
  if (unavailable.length === 0) return null;
  const names = nameList(unavailable.map((item) => item.productName));
  const one = unavailable.length === 1;
  const title = one ? 'Produto fora de linha no carrinho' : 'Produtos fora de linha no carrinho';
  const description =
    remainingCount === 0
      ? `${names} ${one ? 'foi desativado' : 'foram desativados'} e o carrinho ficou sem itens válidos. Fale com o comprador antes de orçar.`
      : `${names} ${one ? 'foi desativado' : 'foram desativados'} e ${one ? 'saiu' : 'saíram'} deste orçamento.`;
  return { title, description };
}
