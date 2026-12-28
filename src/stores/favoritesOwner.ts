/**
 * Favoritos guardados no aparelho, separados por pessoa.
 *
 * A chave ativa continua sendo `product-favorites` e sempre guarda a lista de
 * quem está logado; a de cada outra pessoa fica em `product-favorites:<id>`.
 * Lista sem dono (primeira abertura) passa a ser de quem estiver logado, uma vez.
 */
export const FAVORITES_KEY = 'product-favorites';
export const FAVORITES_OWNER_KEY = 'product-favorites:owner';

const keyOf = (userId: string) => `${FAVORITES_KEY}:${userId}`;

type Entry = { productId?: unknown };

function readList(key: string): Entry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item): item is Entry => item !== null && typeof item === 'object')
      : [];
  } catch {
    return [];
  }
}

/** A lista ativa do aparelho é de outra pessoa (não pode subir para esta conta). */
export function favoritesBelongToOther(userId: string): boolean {
  const owner = localStorage.getItem(FAVORITES_OWNER_KEY);
  return !!owner && owner !== userId;
}

/** Troca a lista ativa para a de `userId` (`null` = ninguém logado). */
export function switchFavoritesOwner(userId: string | null): void {
  const owner = localStorage.getItem(FAVORITES_OWNER_KEY);
  if (owner === userId) return;

  // Guarda antes de apagar: se o armazenamento estiver cheio, nada se perde.
  if (owner) {
    localStorage.setItem(keyOf(owner), JSON.stringify(readList(FAVORITES_KEY)));
    localStorage.removeItem(FAVORITES_KEY);
    localStorage.removeItem(FAVORITES_OWNER_KEY);
  }
  if (!userId) return;

  const saved = readList(keyOf(userId));
  const ids = new Set(saved.map((item) => item.productId));
  const ownerless = readList(FAVORITES_KEY).filter((item) => !ids.has(item.productId));
  localStorage.setItem(FAVORITES_KEY, JSON.stringify([...saved, ...ownerless]));
  localStorage.setItem(FAVORITES_OWNER_KEY, userId);
  localStorage.removeItem(keyOf(userId));
}
