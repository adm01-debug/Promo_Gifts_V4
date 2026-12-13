/**
 * MinQuantityInfo — "Mín. N" do hero da PDP + "Múltiplo: N un" (Medallion 4.3).
 * O múltiplo de venda só aparece quando > 1; para os demais produtos nada muda.
 */
import { Tag } from 'lucide-react';

import { useVariantSaleMultiplier } from '@/hooks/products/useVariantSaleMultiplier';
import type { Product, ProductVariation } from '@/types/product-catalog';

interface MinQuantityInfoProps {
  product: Pick<Product, 'variations'>;
  variant: ProductVariation | null;
  min: number;
}

export function MinQuantityInfo({ product, variant, min }: MinQuantityInfoProps) {
  const saleMultiplier = useVariantSaleMultiplier(product.variations, variant?.id);

  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <Tag className="h-3 w-3 shrink-0 text-primary" />
      <span className="font-medium">Mín. {min}</span>
      {saleMultiplier !== null && (
        <span className="font-medium">· Múltiplo: {saleMultiplier} un</span>
      )}
    </div>
  );
}
