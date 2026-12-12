import { ProductFaqSection } from './ProductFaqSection';
import { ProductPropertiesSection } from './ProductPropertiesSection';

interface Props {
  productId: string;
  categoryId: string | null;
}

/** Seções informativas da PDP (características e FAQ); cada uma some sozinha quando não há dado. */
export function ProductDetailExtras({ productId, categoryId }: Props) {
  return (
    <div className="space-y-8">
      <ProductPropertiesSection productId={productId} />
      <ProductFaqSection productId={productId} categoryId={categoryId} />
    </div>
  );
}
