import type { Product } from '@/hooks/products';
import type { FavoriteVariantInfo } from '@/stores/useFavoritesStore';
import type { ActiveColorFilter } from '@/utils/color-image-resolver';

export interface VirtualizedProductGridProps {
  products: Product[];
  isLoading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  columns?: number;
  onProductClick?: (productId: string, colorName?: string) => void;
  isFavorited?: (productId: string) => boolean;
  onToggleFavorite?: (productId: string) => void;
  /** FIX B-4: favoritar com variante pelo card — ver ProductCardProps.onFavoriteAdd */
  onFavoriteAdd?: (product: Product, variant?: FavoriteVariantInfo) => void;
  isInCompare?: (productId: string) => boolean;
  onToggleCompare?: (productId: string) => { added: boolean; isFull: boolean };
  canAddToCompare?: boolean;
  onShare?: (product: Product) => void;
  // Filter controls
  activeFiltersCount?: number;
  sortBy?: string;
  onSortChange?: (value: string) => void;
  onOpenFilters?: () => void;
  onClearFilters?: () => void;
  viewMode?: 'grid' | 'list' | 'table';
  onViewModeChange?: (mode: 'grid' | 'list' | 'table') => void;
  showFilterBar?: boolean;
  /** Filtros de cor ativos para mostrar imagem especifica da cor no card */
  activeColorFilter?: ActiveColorFilter | null;
  /** Column selector React node to render in the filter bar */
  columnSelector?: React.ReactNode;
  /** External selection mode */
  selectionMode?: boolean;
  /** External selected IDs */
  selectedIds?: Set<string>;
  /** External toggle handler */
  onToggleSelect?: (id: string) => void;
  onStatusClick?: (type: string, value?: number | string) => void;
  /**
   * BUG-SCROLL-01 FIX: Chave que muda SOMENTE em filter/sort -- NUNCA em load-more.
   * Quando muda, o grid rola ao topo. Quando `undefined` (padrao legado), o scroll
   * reset ocorre em toda mudanca de referencia do array (FiltersPage: backward-compat).
   */
  scrollResetKey?: string;
}
