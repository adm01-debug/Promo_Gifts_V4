/**
 * CategorySuggestionChip — "Sugestão: <categoria>" abaixo do seletor de Categoria do produto.
 *
 * Lê a sugestão pelo nome (useCategorySuggestion: classificadores específicos de porta-copo, porta-retrato,
 * porta-garrafa, cantil porta-whisky, porta-caneta e kit executivo, mais o classificador geral). Nunca grava
 * sozinho: "Aplicar" só preenche o campo Categoria do formulário; quem salva o produto é a pessoa.
 * Sem sugestão, ou sugestão igual à categoria atual, o chip some.
 */
import { useEffect, useState } from 'react';
import { Lightbulb, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCategorySuggestion } from '@/hooks/products/useCategorySuggestion';

const DEBOUNCE_MS = 700;

interface Props {
  productName: string;
  currentCategoryId: string;
  onApply: (categoryId: string) => void;
}

export function CategorySuggestionChip({ productName, currentCategoryId, onApply }: Props) {
  const [debouncedName, setDebouncedName] = useState(productName);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedName(productName), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [productName]);

  const { data, isFetching, isError, refetch } = useCategorySuggestion(debouncedName);

  if (isFetching && !data) {
    return <Skeleton className="mt-2 h-7 w-64" data-testid="category-suggestion-loading" />;
  }
  if (isError) {
    return (
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground" data-testid="category-suggestion-error">
        Não foi possível sugerir categoria pelo nome.
        <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (!data || data.categoryId === currentCategoryId) return null;

  return (
    <div
      className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2.5 py-1.5 text-xs"
      data-testid="category-suggestion"
    >
      <Lightbulb className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      <span>
        Sugestão: <strong>{data.label}</strong>
      </span>
      {data.confidence === 'baixa' && (
        <Badge variant="outline" data-testid="category-suggestion-low">
          confiança baixa
        </Badge>
      )}
      {data.details.length > 0 && (
        <span className="text-muted-foreground" data-testid="category-suggestion-details">
          {data.details.join(' · ')}
        </span>
      )}
      <Button
        type="button"
        size="sm"
        className="h-6 px-2 text-xs"
        onClick={() => onApply(data.categoryId)}
      >
        {isFetching && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
        Aplicar
      </Button>
    </div>
  );
}
