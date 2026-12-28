import { ProductCatalogInfoBlock } from '@/components/products/ProductCatalogInfoBlock';
import { NotebookSpecsSection } from './NotebookSpecsSection';
import { ProductFaqSection } from './ProductFaqSection';
import { ProductPropertiesSection } from './ProductPropertiesSection';
import { ProductUsageSection } from './ProductUsageSection';

interface Props {
  productId: string;
  categoryId: string | null;
  /** Nome da categoria, so para o aviso de quantidade minima ("minimo da categoria X"). */
  categoryName?: string | null;
}

/** Seções informativas da PDP (características, modo de uso e FAQ); cada uma some sozinha quando não há dado. */
export function ProductDetailExtras({ productId, categoryId, categoryName }: Props) {
  return (
    <div className="space-y-8">
      {/* Quantidade minima da categoria, acessorios/embalagens sugeridos e composicao
          de material: os 3 hooks existem e nenhuma tela os chamava. O bloco some
          sozinho quando nao ha dado, por isso entra antes das caracteristicas. */}
      <ProductCatalogInfoBlock
        productId={productId}
        categoryId={categoryId}
        categoryName={categoryName}
      />
      <ProductPropertiesSection productId={productId} />
      <NotebookSpecsSection productId={productId} />
      <ProductUsageSection productId={productId} />
      <ProductFaqSection productId={productId} categoryId={categoryId} />
    </div>
  );
}
