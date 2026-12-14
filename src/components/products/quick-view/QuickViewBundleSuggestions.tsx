import { BundleSuggestionCard } from '@/components/cart/BundleSuggestionCard';

interface QuickViewBundleSuggestionsProps {
  productId: string;
  onAddToCart?: (productId: string, quantity: number) => void;
}

/**
 * Cross-sell dentro do QuickView: usa o histórico de `quote_items`
 * (`get_bundle_suggestions`) para sugerir o que costuma ser orçado junto.
 * Fica num arquivo próprio porque `ProductQuickView.tsx` está no baseline
 * de tamanho (745 linhas) e não pode crescer.
 */
export function QuickViewBundleSuggestions({ productId, onAddToCart }: QuickViewBundleSuggestionsProps) {
  return (
    <BundleSuggestionCard
      productId={productId}
      className="mx-1 mt-3"
      onAdd={onAddToCart ? (suggestion) => onAddToCart(suggestion.product_id, 1) : undefined}
    />
  );
}