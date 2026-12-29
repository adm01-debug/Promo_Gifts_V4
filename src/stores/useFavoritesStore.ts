import { create } from 'zustand';
import { logger } from '@/lib/logger';

const STORAGE_KEY = 'product-favorites';
/** Em aparelho compartilhado cada pessoa enxerga a propria lista. */
const OWNER_KEY = 'product-favorites:owner';

export interface FavoriteVariantInfo {
  color_name?: string | null;
  color_hex?: string | null;
  size_code?: string | null;
  variant_id?: string | null;
  thumbnail?: string | null;
}

export interface FavoriteItem {
  productId: string;
  addedAt: string;
  variant?: FavoriteVariantInfo;
}

interface FavoritesState {
  favorites: FavoriteItem[];
  favoriteIds: Set<string>;
  isLoaded: boolean;
}

interface FavoritesActions {
  addFavorite: (productId: string, variant?: FavoriteVariantInfo) => void;
  removeFavorite: (productId: string) => void;
  toggleFavorite: (productId: string, variant?: FavoriteVariantInfo) => void;
  isFavorite: (productId: string) => boolean;
  clearFavorites: () => void;
  getFavoriteVariant: (productId: string) => FavoriteVariantInfo | undefined;
  /** Liga a lista atual ? pessoa logada e troca a lista quando outra pessoa entra. */
  setOwner: (userId: string | null) => void;
}

interface FavoritesStore extends FavoritesState, FavoritesActions {
  favoriteCount: number;
}

function loadFromStorage(): FavoriteItem[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    // Filter out corrupted entries missing the required productId field
    return parsed.filter(
      (item): item is FavoriteItem =>
        item !== null && typeof item === 'object' && typeof item.productId === 'string',
    );
  } catch (err) {
    logger.warn('[useFavoritesStore] Failed to load from localStorage', err);
    // Clear the corrupted entry so the next load starts fresh
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* quota full or private mode — ignore */
    }
    return [];
  }
}

type OwnerLists = Record<string, FavoriteItem[]>;

function ownerSlot(userId: string | null) {
  return userId ?? 'anon';
}

function loadOwnerLists(): OwnerLists {
  try {
    const stored = localStorage.getItem(OWNER_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveOwnerLists(lists: OwnerLists) {
  try {
    localStorage.setItem(OWNER_KEY, JSON.stringify(lists));
  } catch (err) {
    logger.warn('[useFavoritesStore] Failed to save owner lists', err);
  }
}

function applyItems(items: FavoriteItem[]) {
  saveToStorage(items);
  useFavoritesStore.setState({
    favorites: items,
    favoriteIds: new Set(items.map((f) => f.productId)),
    favoriteCount: items.length,
  });
}

function saveToStorage(items: FavoriteItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    logger.warn('[useFavoritesStore] Failed to save to localStorage (quota exceeded?)', err);
  }
}

export const useFavoritesStore = create<FavoritesStore>((set, get) => {
  const initial = loadFromStorage();
  return {
    favorites: initial,
    favoriteIds: new Set(initial.map((f) => f.productId)),
    favoriteCount: initial.length,
    isLoaded: true,

    addFavorite: (productId: string, variant?: FavoriteVariantInfo) => {
      const { favoriteIds, favorites } = get();
      if (favoriteIds.has(productId)) return;
      const next = [...favorites, { productId, addedAt: new Date().toISOString(), variant }];
      const nextIds = new Set(favoriteIds).add(productId);
      saveToStorage(next);
      set({ favorites: next, favoriteIds: nextIds, favoriteCount: next.length });
    },

    removeFavorite: (productId: string) => {
      const next = get().favorites.filter((f) => f.productId !== productId);
      const nextIds = new Set(get().favoriteIds);
      nextIds.delete(productId);
      saveToStorage(next);
      set({ favorites: next, favoriteIds: nextIds, favoriteCount: next.length });
    },

    toggleFavorite: (productId: string, variant?: FavoriteVariantInfo) => {
      const { favorites, favoriteIds } = get();
      const exists = favoriteIds.has(productId);
      const next = exists
        ? favorites.filter((f) => f.productId !== productId)
        : [...favorites, { productId, addedAt: new Date().toISOString(), variant }];
      const nextIds = new Set(favoriteIds);
      if (exists) nextIds.delete(productId);
      else nextIds.add(productId);
      saveToStorage(next);
      set({ favorites: next, favoriteIds: nextIds, favoriteCount: next.length });
    },

    isFavorite: (productId: string) => get().favoriteIds.has(productId),

    getFavoriteVariant: (productId: string) =>
      get().favorites.find((f) => f.productId === productId)?.variant,

    clearFavorites: () => {
      saveToStorage([]);
      set({ favorites: [], favoriteIds: new Set(), favoriteCount: 0 });
    },

    setOwner: (userId: string | null) => {
      const slot = ownerSlot(userId);
      const lists = loadOwnerLists();
      const previousOwner = localStorage.getItem(OWNER_KEY + ':current');

      if (lists[slot]) {
        applyItems(lists[slot]);
      } else {
        const current = get().favorites;
        if (previousOwner === null) {
          // Primeira vez: quem ja usava o aparelho fica com os favoritos atuais.
          lists[slot] = current;
        } else {
          lists[slot] = [];
        }
        saveOwnerLists(lists);
        applyItems(lists[slot]);
      }

      try {
        localStorage.setItem(OWNER_KEY + ':current', slot);
      } catch {
        /* ignore */
      }
    },
  };
});
